const express = require('express');
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');
const cors = require('cors');
const bcrypt = require('bcryptjs');

const db = require('./lib/db');
const { createSession, userFromToken, tokenFromReq, requireAuth, requireAdmin, isAdmin } = require('./lib/auth');
const { METHODS, parseOpts, dayTimings, monthTimings } = require('./lib/timings');
const whatsapp = require('./lib/whatsapp');
const books = require('./lib/books');
const hadithPool = require('./data/hadith');
const sahaba = require('./data/sahaba');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*', methods: ['GET', 'POST'] } });

app.use(cors({ origin: '*' }));
app.use(express.json({ limit: '2mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const PRAYER_KEYS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
// v1 stored true/false; v2 also stores how it was prayed.
const PRAYER_STATUSES = [true, false, 'jamaat', 'ontime', 'late', 'qaza', 'missed'];
const EXTRA_KEYS = ['tahajjud', 'ishraq', 'duha', 'morningAdhkar', 'eveningAdhkar', 'fasting', 'quranPages', 'sadaqah', 'note'];
const isDateKey = (k) => /^\d{4}-\d{2}-\d{2}$/.test(k);
const isDone = (v) => v === true || v === 'true' || v === 'jamaat' || v === 'ontime' || v === 'late' || v === 'qaza';

// ── 1. AUTH ──
const cleanName = (u) => String(u || '').toLowerCase().trim();

app.post('/api/auth/register', async (req, res) => {
    try {
        const username = cleanName(req.body.username);
        const password = String(req.body.password || '');
        if (!/^[a-z0-9_.]{3,24}$/.test(username)) {
            return res.status(400).json({ error: 'Username must be 3–24 letters, numbers, _ or .' });
        }
        if (username.startsWith('guest_')) return res.status(400).json({ error: 'That username is reserved.' });
        if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters.' });
        if (await db.users.findOne({ username })) return res.status(400).json({ error: 'Username already taken.' });

        await db.users.insert({ username, password: await bcrypt.hash(password, 10), createdAt: new Date() });
        const token = await createSession(username);
        res.json({ success: true, username, token, isAdmin: isAdmin(username) });
    } catch (err) {
        res.status(500).json({ error: 'Registration failed.' });
    }
});

app.post('/api/auth/login', async (req, res) => {
    try {
        const username = cleanName(req.body.username);
        const user = await db.users.findOne({ username });
        if (!user || !(await bcrypt.compare(String(req.body.password || ''), user.password))) {
            return res.status(400).json({ error: 'Wrong username or password.' });
        }
        const token = await createSession(username);
        res.json({ success: true, username, token, isAdmin: isAdmin(username) });
    } catch (err) {
        res.status(500).json({ error: 'Login failed.' });
    }
});

app.get('/api/auth/me', requireAuth, (req, res) => res.json({ username: req.username, isAdmin: req.isAdmin }));

app.post('/api/auth/logout', async (req, res) => {
    const token = tokenFromReq(req);
    if (token) await db.sessions.remove({ token });
    res.json({ success: true });
});

// ── 2. PRAYER HISTORY ──
const recordQuery = (username, dateKey) => ({ username, dateKey, type: { $exists: false } });

app.get('/api/history', requireAuth, async (req, res) => {
    const records = await db.history.find({ username: req.username, type: { $exists: false } });
    res.json(records.map(r => ({ dateKey: r.dateKey, prayers: r.prayers || {}, extras: r.extras || {} })));
});

// v1-compatible: { dateKey, prayerKey, isChecked } — v2 may send { status } instead.
app.post('/api/history/toggle', requireAuth, async (req, res) => {
    const { dateKey, prayerKey } = req.body;
    const status = req.body.status !== undefined ? req.body.status : !!req.body.isChecked;
    if (!isDateKey(dateKey) || !PRAYER_KEYS.includes(prayerKey) || !PRAYER_STATUSES.includes(status)) {
        return res.status(400).json({ error: 'Invalid tracking data.' });
    }
    const r = (await db.history.findOne(recordQuery(req.username, dateKey))) || { username: req.username, dateKey, prayers: {} };
    r.prayers = { ...(r.prayers || {}), [prayerKey]: status };
    delete r._id;
    await db.history.update(recordQuery(req.username, dateKey), r, { upsert: true });
    res.json({ success: true });
});

app.post('/api/history/extras', requireAuth, async (req, res) => {
    const { dateKey, key } = req.body;
    let value = req.body.value;
    if (!isDateKey(dateKey) || !EXTRA_KEYS.includes(key)) return res.status(400).json({ error: 'Invalid data.' });
    if (key === 'quranPages') value = Math.max(0, Math.min(604, parseInt(value, 10) || 0));
    else if (key === 'note') value = String(value || '').slice(0, 500);
    else value = !!value;
    const r = (await db.history.findOne(recordQuery(req.username, dateKey))) || { username: req.username, dateKey, prayers: {} };
    r.extras = { ...(r.extras || {}), [key]: value };
    delete r._id;
    await db.history.update(recordQuery(req.username, dateKey), r, { upsert: true });
    res.json({ success: true });
});

// Merge guest (local) records into the account after sign-up / sign-in.
app.post('/api/history/import', requireAuth, async (req, res) => {
    const records = Array.isArray(req.body.records) ? req.body.records.slice(0, 3660) : [];
    let merged = 0;
    for (const rec of records) {
        if (!rec || !isDateKey(rec.dateKey)) continue;
        const existing = (await db.history.findOne(recordQuery(req.username, rec.dateKey))) || { username: req.username, dateKey: rec.dateKey, prayers: {}, extras: {} };
        PRAYER_KEYS.forEach(k => {
            const v = rec.prayers ? rec.prayers[k] : undefined;
            if (PRAYER_STATUSES.includes(v) && !isDone(existing.prayers?.[k])) existing.prayers = { ...existing.prayers, [k]: v };
        });
        if (rec.extras && typeof rec.extras === 'object') {
            EXTRA_KEYS.forEach(k => { if (rec.extras[k] !== undefined && existing.extras?.[k] === undefined) existing.extras = { ...existing.extras, [k]: rec.extras[k] }; });
        }
        delete existing._id;
        await db.history.update(recordQuery(req.username, rec.dateKey), existing, { upsert: true });
        merged++;
    }
    res.json({ success: true, merged });
});

// v1 analytics endpoint, now tied to the signed-in user.
app.get('/api/history/analytics', requireAuth, async (req, res) => {
    const userHistory = await db.history.find({ username: req.username, type: { $exists: false } });
    let totalPrayersOffered = 0;
    userHistory.forEach(day => Object.values(day.prayers || {}).forEach(v => { if (isDone(v)) totalPrayersOffered++; }));
    res.json({ totalPrayersOffered, daysTracked: userHistory.length || 1, rawHistory: userHistory });
});

// ── 3. QAZA (MAKE-UP PRAYERS) ──
app.get('/api/qaza', requireAuth, async (req, res) => {
    const u = await db.users.findOne({ username: req.username });
    res.json(u.qaza || {});
});
app.put('/api/qaza', requireAuth, async (req, res) => {
    const qaza = {};
    [...PRAYER_KEYS, 'witr'].forEach(k => (qaza[k] = Math.max(0, Math.min(100000, parseInt(req.body[k], 10) || 0))));
    qaza.madeUp = Math.max(0, parseInt(req.body.madeUp, 10) || 0);
    await db.users.update({ username: req.username }, { $set: { qaza } });
    res.json(qaza);
});

// ── 4. PRAYER TIMES ──
app.get('/api/timings', (req, res) => {
    try {
        const opts = parseOpts(req.query);
        let ymd;
        if (isDateKey(req.query.date)) {
            const [y, m, d] = req.query.date.split('-').map(Number);
            ymd = { y, m, d };
        }
        res.json(dayTimings(opts, ymd));
    } catch (e) {
        res.status(500).json({ error: 'Could not calculate prayer times.' });
    }
});

app.get('/api/timings/month', (req, res) => {
    try {
        const opts = parseOpts(req.query);
        const now = new Date();
        const year = parseInt(req.query.year, 10) || now.getFullYear();
        const month = Math.min(12, Math.max(1, parseInt(req.query.month, 10) || now.getMonth() + 1));
        res.json({ year, month, meta: opts, days: monthTimings(opts, year, month) });
    } catch (e) {
        res.status(500).json({ error: 'Could not build the timetable.' });
    }
});

app.get('/api/methods', (req, res) => res.json(METHODS));

// ── 5. CONTENT ──
app.get('/api/hadith', (req, res) => {
    if (req.query.daily) {
        const day = Math.floor(Date.now() / 864e5);
        return res.json(hadithPool[day % hadithPool.length]);
    }
    res.json(hadithPool[Math.floor(Math.random() * hadithPool.length)]);
});

app.get('/api/sahaba', (req, res) => res.json(sahaba));

books.routes(app, { requireAdmin });
whatsapp.routes(app, { requireAuth, requireAdmin });

// ── 6. COMMUNITY CHAT (24-HOUR WINDOW) ──
app.get('/api/chat/history', async (req, res) => {
    try {
        const since = new Date(Date.now() - 24 * 3600 * 1000);
        const messages = await db.history.find({ type: 'chat_message', timestampRaw: { $gte: since } }).sort({ timestampRaw: 1 });
        res.json(messages.map(m => ({ alias: m.alias, text: m.text, timestamp: m.timestamp, timestampRaw: m.timestampRaw })));
    } catch (err) {
        res.status(500).json({ error: 'Failed to load chat.' });
    }
});

let online = 0;
io.on('connection', async (socket) => {
    online++;
    io.emit('onlineCount', online);

    // Signed-in users are identified by their session token; guests may post as Guest_####.
    const { token, guest } = socket.handshake.auth || {};
    const username = await userFromToken(token).catch(() => null);
    socket.data.alias = username || (/^Guest_\d{4}$/.test(guest || '') ? guest : null);
    socket.data.lastSent = 0;

    socket.on('sendMessage', async (data) => {
        const text = String((data && data.text) || '').trim().slice(0, 300);
        if (!socket.data.alias || !text) return;
        if (Date.now() - socket.data.lastSent < 1500) return; // simple flood guard
        socket.data.lastSent = Date.now();

        const msg = {
            type: 'chat_message',
            alias: socket.data.alias,
            text,
            timestamp: new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }),
            timestampRaw: new Date(),
        };
        try {
            await db.history.insert(msg);
            io.emit('incomingMessage', { alias: msg.alias, text: msg.text, timestamp: msg.timestamp, timestampRaw: msg.timestampRaw });
        } catch (err) {
            console.error('Chat message write error.');
        }
    });

    socket.on('disconnect', () => {
        online = Math.max(0, online - 1);
        io.emit('onlineCount', online);
    });
});

// SPA fallback for unknown non-API routes
app.use((req, res, next) => {
    if (req.method === 'GET' && !req.path.startsWith('/api/')) return res.sendFile(path.join(__dirname, 'public', 'index.html'));
    next();
});

const PORT = process.env.PORT || 3040;
server.listen(PORT, () => {
    console.log('====================================================');
    console.log(` 🕌 SALAH TRACKER v2 RUNNING ON PORT ${PORT}`);
    console.log('====================================================');
    whatsapp.init();
});
