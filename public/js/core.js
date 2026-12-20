// ═══ CORE: config, state, API client, data store, helpers ═══

// Live: same origin. Local file/other port testing: the Node server on 3040.
const BACKEND_URL = (location.protocol === 'file:') ? 'http://localhost:3040' : '';

const PRAYERS_DEF = [
    { key: 'fajr',    name: 'Fajr',    arabic: 'الفجر',  note: '2 Sunnah + 2 Fard (valid till sunrise)' },
    { key: 'dhuhr',   name: 'Dhuhr',   arabic: 'الظهر',  note: '4 Sunnah + 4 Fard + 2 Sunnah' },
    { key: 'asr',     name: 'Asr',     arabic: 'العصر',  note: '4 Fard' },
    { key: 'maghrib', name: 'Maghrib', arabic: 'المغرب', note: '3 Fard + 2 Sunnah + 2 Nafl' },
    { key: 'isha',    name: 'Isha',    arabic: 'العشاء', note: '4 Fard + 2 Sunnah + 3 Witr' },
];
const PRAYER_KEYS = PRAYERS_DEF.map(p => p.key);

const STATUSES = [
    { key: 'jamaat', icon: '🕌', label: 'Jamaat' },
    { key: 'ontime', icon: '✅', label: 'On time' },
    { key: 'late',   icon: '⏰', label: 'Late' },
    { key: 'missed', icon: '✖',  label: 'Missed' },
];

// v1 stored `true` for a completed prayer: treat it as "on time".
const normStatus = (v) => (v === true || v === 'true') ? 'ontime' : (v === 'qaza' ? 'late' : (v || null));
const isDone = (v) => ['ontime', 'jamaat', 'late'].includes(normStatus(v));

// ── State ──
const App = {
    user: null,         // username or Guest_####
    token: null,
    isGuest: true,
    isAdmin: false,
    history: {},        // dateKey -> { prayers, extras }
    times: {},          // today's timings payload
    viewDate: null,     // dateKey shown in the tracker
    coords: null,       // { lat, lng, city }
    settings: {},
};

const DEFAULT_SETTINGS = {
    method: 'Karachi', madhab: 'Hanafi', clock: '12', theme: 'auto',
    notify: false, notifyOffset: 0, sound: true, location: null,
};

function loadSettings() {
    try { App.settings = { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem('salah_settings') || '{}') }; }
    catch { App.settings = { ...DEFAULT_SETTINGS }; }
}
function persistSettings() { localStorage.setItem('salah_settings', JSON.stringify(App.settings)); }

// ── Helpers ──
const $ = (id) => document.getElementById(id);
const pad = (n) => String(n).padStart(2, '0');
const tz = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

// Local calendar date (v1 used UTC, which logged early-morning prayers on the wrong day).
function dateKeyOf(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function todayKey() { return dateKeyOf(new Date()); }
function keyToDate(k) { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); }
function addDays(k, n) { const d = keyToDate(k); d.setDate(d.getDate() + n); return dateKeyOf(d); }

function escapeHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function fmtTime(iso) {
    if (!iso) return '--:--';
    const d = new Date(iso);
    return App.settings.clock === '24'
        ? `${pad(d.getHours())}:${pad(d.getMinutes())}`
        : d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
}

let toastTimer;
function toast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}

async function api(path, { method = 'GET', body, form } = {}) {
    const headers = {};
    if (App.token) headers.Authorization = `Bearer ${App.token}`;
    if (body) headers['Content-Type'] = 'application/json';
    const res = await fetch(BACKEND_URL + path, { method, headers, body: form || (body ? JSON.stringify(body) : undefined) });
    let data = null;
    try { data = await res.json(); } catch {}
    if (res.status === 401 && App.token) { sessionExpired(); }
    if (!res.ok) throw new Error((data && data.error) || `Request failed (${res.status})`);
    return data;
}

// ── Data store: server for accounts, localStorage for guests ──
const GUEST_KEY = 'salah_guest_history';
const Store = {
    async loadHistory() {
        if (App.isGuest) {
            try { App.history = JSON.parse(localStorage.getItem(GUEST_KEY) || '{}'); } catch { App.history = {}; }
            return App.history;
        }
        const rows = await api('/api/history');
        App.history = {};
        rows.forEach(r => (App.history[r.dateKey] = { prayers: r.prayers || {}, extras: r.extras || {} }));
        return App.history;
    },
    day(dateKey) {
        if (!App.history[dateKey]) App.history[dateKey] = { prayers: {}, extras: {} };
        const d = App.history[dateKey];
        d.prayers = d.prayers || {}; d.extras = d.extras || {};
        return d;
    },
    saveGuest() { localStorage.setItem(GUEST_KEY, JSON.stringify(App.history)); },
    async setPrayer(dateKey, key, status) {
        this.day(dateKey).prayers[key] = status || false;
        if (App.isGuest) return this.saveGuest();
        await api('/api/history/toggle', { method: 'POST', body: { dateKey, prayerKey: key, status: status || false } });
    },
    async setExtra(dateKey, key, value) {
        this.day(dateKey).extras[key] = value;
        if (App.isGuest) return this.saveGuest();
        await api('/api/history/extras', { method: 'POST', body: { dateKey, key, value } });
    },
    async getQaza() {
        if (App.isGuest) { try { return JSON.parse(localStorage.getItem('salah_guest_qaza') || '{}'); } catch { return {}; } }
        return api('/api/qaza');
    },
    async setQaza(q) {
        if (App.isGuest) { localStorage.setItem('salah_guest_qaza', JSON.stringify(q)); return q; }
        return api('/api/qaza', { method: 'PUT', body: q });
    },
};

// ── Stats shared by the dashboard and Insights ──
function dayCount(dateKey) {
    const d = App.history[dateKey];
    if (!d || !d.prayers) return 0;
    return PRAYER_KEYS.filter(k => isDone(d.prayers[k])).length;
}

function computeStats() {
    const keys = Object.keys(App.history).filter(k => Object.values(App.history[k].prayers || {}).some(v => v !== false && v != null)).sort();
    let total = 0, jamaat = 0;
    keys.forEach(k => PRAYER_KEYS.forEach(p => {
        const s = normStatus(App.history[k].prayers[p]);
        if (isDone(s)) total++;
        if (s === 'jamaat') jamaat++;
    }));

    // Streak = consecutive days with all 5 prayers. Today counts only once complete.
    const today = todayKey();
    let current = 0;
    let cursor = dayCount(today) === 5 ? today : addDays(today, -1);
    while (dayCount(cursor) === 5) { current++; cursor = addDays(cursor, -1); }

    let best = 0, run = 0, prev = null;
    keys.forEach(k => {
        if (dayCount(k) === 5) {
            run = (prev && addDays(prev, 1) === k) ? run + 1 : 1;
            prev = k;
            best = Math.max(best, run);
        }
    });

    const days = keys.length;
    return {
        total, days, current, best,
        consistency: days ? Math.round((total / (days * 5)) * 100) : 0,
        jamaatRate: total ? Math.round((jamaat / total) * 100) : 0,
        jamaat,
    };
}

function sessionExpired() {
    App.token = null;
    localStorage.removeItem('salah_token');
    localStorage.removeItem('salah_user');
    toast('Your session ended. Please sign in again.');
    setTimeout(() => location.reload(), 1200);
}
