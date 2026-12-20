// WhatsApp notifications: provider switch, send queue, user subscriptions, group reminders.
// WHATSAPP_PROVIDER = webjs | cloud | none (default none)
const cron = require('node-cron');
const db = require('../db');
const { parseOpts, dayTimings } = require('../timings');
const hadith = require('../../data/hadith');

const PROVIDER = (process.env.WHATSAPP_PROVIDER || 'none').toLowerCase();
const provider = PROVIDER === 'webjs' ? require('./webjs')
    : PROVIDER === 'cloud' ? require('./cloud')
    : null;

const PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
const NAMES = { fajr: 'Fajr', dhuhr: 'Dhuhr', asr: 'Asr', maghrib: 'Maghrib', isha: 'Isha' };
const SEND_GAP_MS = 2500; // spacing between messages lowers the ban risk on web.js

// ── Send queue ──
const queue = [];
let draining = false;
function enqueue(to, text) {
    queue.push({ to, text });
    if (!draining) drain();
}
async function drain() {
    draining = true;
    while (queue.length) {
        const { to, text } = queue.shift();
        try { await provider.sendText(to, text); }
        catch (e) { console.error('[whatsapp] send failed to', to.slice(-4), e.message); }
        await new Promise(r => setTimeout(r, SEND_GAP_MS));
    }
    draining = false;
}

// ── Message builders ──
function reminderText(prayer, timeStr, offset, city) {
    const where = city ? ` in ${city}` : '';
    return offset > 0
        ? `🕌 ${NAMES[prayer]} is in ${offset} minutes (${timeStr}${where}). Get ready for Salah.`
        : `🕌 It is time for ${NAMES[prayer]} (${timeStr}${where}). Hayya 'ala-s-Salah — come to prayer.`;
}
function hadithText() {
    const day = Math.floor(Date.now() / 864e5);
    const h = hadith[day % hadith.length];
    return `📜 Hadith of the Day\n\n${h.arabic}\n\n"${h.text}"\n— ${h.source}`;
}

// ── Scheduler (every minute) ──
const sent = new Set();
let sentDay = '';

function localHM(tz) {
    return new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date());
}

function dueMessages(target, now) {
    const opts = parseOpts(target);
    const t = dayTimings(opts);
    const offset = Math.max(0, Math.min(60, parseInt(target.offset, 10) || 0));
    const out = [];
    for (const p of PRAYERS) {
        if (target.prayers && target.prayers[p] === false) continue;
        const fireAt = new Date(t.iso[p]).getTime() - offset * 60000;
        if (now >= fireAt && now < fireAt + 60000) {
            out.push({ key: `${t.meta.date}:${p}`, text: reminderText(p, t[p], offset, target.city) });
        }
    }
    if (target.dailyHadith && localHM(opts.tz) === (target.hadithTime || '07:00')) {
        out.push({ key: `${t.meta.date}:hadith`, text: hadithText() });
    }
    return out;
}

async function tick() {
    if (!provider || provider.status().status !== 'ready') return;
    const today = new Date().toISOString().slice(0, 10);
    if (today !== sentDay) { sent.clear(); sentDay = today; }
    const now = Date.now();

    const users = await db.users.find({ 'whatsapp.verified': true, 'whatsapp.enabled': true });
    for (const u of users) {
        for (const m of dueMessages(u.whatsapp, now)) {
            const k = `u:${u.username}:${m.key}`;
            if (!sent.has(k)) { sent.add(k); enqueue(u.whatsapp.phone, m.text); }
        }
    }
    if (provider.supportsGroups) {
        const groups = await db.waGroups.find({ enabled: true });
        for (const g of groups) {
            for (const m of dueMessages(g, now)) {
                const k = `g:${g.chatId}:${m.key}`;
                if (!sent.has(k)) { sent.add(k); enqueue(g.chatId, m.text); }
            }
        }
    }
}

function init() {
    if (!provider) {
        console.log('[whatsapp] Disabled (set WHATSAPP_PROVIDER=webjs or cloud to enable).');
        return;
    }
    provider.start();
    cron.schedule('* * * * *', () => tick().catch(e => console.error('[whatsapp] tick', e.message)));
    console.log(`[whatsapp] Provider: ${provider.name}`);
}

// ── HTTP routes ──
function routes(app, { requireAuth, requireAdmin }) {
    const enabled = () => !!provider;

    app.get('/api/whatsapp/config', (req, res) => {
        res.json({ enabled: enabled(), provider: provider ? provider.name : 'none', groups: !!provider?.supportsGroups });
    });

    app.get('/api/whatsapp/me', requireAuth, async (req, res) => {
        const u = await db.users.findOne({ username: req.username });
        const w = u?.whatsapp || null;
        res.json(w ? { phone: w.phone, verified: !!w.verified, enabled: !!w.enabled, offset: w.offset || 0,
            prayers: w.prayers || {}, dailyHadith: !!w.dailyHadith, city: w.city || '' } : null);
    });

    // Step 1: save number + send a 6-digit code to prove the number belongs to the user.
    app.post('/api/whatsapp/subscribe', requireAuth, async (req, res) => {
        if (!enabled()) return res.status(400).json({ error: 'WhatsApp notifications are not enabled on this server.' });
        const phone = String(req.body.phone || '').replace(/\D/g, '');
        if (phone.length < 10 || phone.length > 15) {
            return res.status(400).json({ error: 'Enter the number with country code, e.g. 919876543210.' });
        }
        const u = await db.users.findOne({ username: req.username });
        const prev = u.whatsapp || {};
        if (prev.codeSentAt && Date.now() - new Date(prev.codeSentAt).getTime() < 60000) {
            return res.status(429).json({ error: 'Please wait a minute before requesting another code.' });
        }
        const code = String(Math.floor(100000 + Math.random() * 900000));
        await db.users.update({ username: req.username }, { $set: {
            whatsapp: { ...prev, phone, verified: false, enabled: false, code, codeSentAt: new Date() },
        } });
        try {
            await provider.sendText(phone, `Your Salah Tracker verification code is ${code}. If you did not request this, ignore this message.`);
            res.json({ success: true });
        } catch (e) {
            res.status(502).json({ error: 'Could not send the code: ' + e.message });
        }
    });

    // Step 2: verify code.
    app.post('/api/whatsapp/verify', requireAuth, async (req, res) => {
        const u = await db.users.findOne({ username: req.username });
        const w = u?.whatsapp;
        if (!w?.code) return res.status(400).json({ error: 'Request a code first.' });
        if (Date.now() - new Date(w.codeSentAt).getTime() > 10 * 60000) return res.status(400).json({ error: 'Code expired. Request a new one.' });
        if (String(req.body.code || '').trim() !== w.code) return res.status(400).json({ error: 'Wrong code.' });
        await db.users.update({ username: req.username }, { $set: { 'whatsapp.verified': true, 'whatsapp.enabled': true }, $unset: { 'whatsapp.code': true } });
        res.json({ success: true });
    });

    // Preferences: which prayers, minutes before, location used for times.
    app.post('/api/whatsapp/preferences', requireAuth, async (req, res) => {
        const b = req.body || {};
        const prayers = {};
        PRAYERS.forEach(p => (prayers[p] = b.prayers ? b.prayers[p] !== false : true));
        const opts = parseOpts(b);
        await db.users.update({ username: req.username }, { $set: {
            'whatsapp.enabled': !!b.enabled,
            'whatsapp.offset': Math.max(0, Math.min(60, parseInt(b.offset, 10) || 0)),
            'whatsapp.prayers': prayers,
            'whatsapp.dailyHadith': !!b.dailyHadith,
            'whatsapp.lat': opts.lat, 'whatsapp.lng': opts.lng, 'whatsapp.tz': opts.tz,
            'whatsapp.method': opts.method, 'whatsapp.madhab': opts.madhab,
            'whatsapp.city': String(b.city || '').slice(0, 60),
        } });
        res.json({ success: true });
    });

    app.delete('/api/whatsapp/me', requireAuth, async (req, res) => {
        await db.users.update({ username: req.username }, { $unset: { whatsapp: true } });
        res.json({ success: true });
    });

    // ── Admin: connection status, QR, groups ──
    app.get('/api/admin/whatsapp/status', requireAdmin, (req, res) => {
        res.json(provider ? provider.status() : { provider: 'none', status: 'disabled' });
    });

    app.get('/api/admin/whatsapp/groups', requireAdmin, async (req, res) => {
        const saved = await db.waGroups.find({});
        let live = [];
        try { live = provider ? await provider.listGroups() : []; } catch {}
        const byId = Object.fromEntries(saved.map(g => [g.chatId, g]));
        live.forEach(g => { if (!byId[g.id]) byId[g.id] = { chatId: g.id, name: g.name, enabled: false }; else byId[g.id].name = g.name; });
        res.json(Object.values(byId));
    });

    app.post('/api/admin/whatsapp/groups', requireAdmin, async (req, res) => {
        const b = req.body || {};
        if (!b.chatId || !String(b.chatId).endsWith('@g.us')) return res.status(400).json({ error: 'Invalid group id.' });
        const opts = parseOpts(b);
        const prayers = {};
        PRAYERS.forEach(p => (prayers[p] = b.prayers ? b.prayers[p] !== false : true));
        const doc = {
            chatId: b.chatId, name: String(b.name || '').slice(0, 100), enabled: !!b.enabled,
            offset: Math.max(0, Math.min(60, parseInt(b.offset, 10) || 0)), prayers,
            dailyHadith: !!b.dailyHadith, hadithTime: /^\d\d:\d\d$/.test(b.hadithTime) ? b.hadithTime : '07:00',
            city: String(b.city || '').slice(0, 60), ...opts,
        };
        await db.waGroups.update({ chatId: b.chatId }, doc, { upsert: true });
        res.json({ success: true });
    });

    app.post('/api/admin/whatsapp/test', requireAdmin, async (req, res) => {
        if (!provider) return res.status(400).json({ error: 'WhatsApp is disabled.' });
        try {
            await provider.sendText(String(req.body.to || ''), '✅ Test message from Salah Tracker.');
            res.json({ success: true });
        } catch (e) { res.status(502).json({ error: e.message }); }
    });
}

module.exports = { init, routes, _dueMessages: dueMessages };
