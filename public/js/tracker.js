// ═══ TRACKER: location, timings, countdown, prayer cards, habits, notifications ═══

const HABITS = [
    { key: 'tahajjud',      icon: '🌌', label: 'Tahajjud' },
    { key: 'ishraq',        icon: '🌅', label: 'Ishraq' },
    { key: 'duha',          icon: '☀️', label: 'Duha / Chasht' },
    { key: 'morningAdhkar', icon: '🌤️', label: 'Morning Adhkar' },
    { key: 'eveningAdhkar', icon: '🌙', label: 'Evening Adhkar' },
    { key: 'fasting',       icon: '🍽️', label: 'Fasting' },
    { key: 'sadaqah',       icon: '🤲', label: 'Sadaqah' },
];

// ── Location ──
function initLocation() {
    const saved = App.settings.location;
    if (saved && saved.lat != null) {
        App.coords = saved;
        showLocation();
        return fetchTimings();
    }
    if (!navigator.geolocation) { showLocation(); return fetchTimings(); }
    $('dateLocDisplay').textContent = '📍 Finding your location...';
    navigator.geolocation.getCurrentPosition(async (pos) => {
        App.coords = { lat: pos.coords.latitude, lng: pos.coords.longitude, city: null, gps: true };
        fetchTimings();
        App.coords.city = await reverseGeocode(App.coords.lat, App.coords.lng);
        showLocation();
    }, () => { showLocation(); fetchTimings(); }, { timeout: 10000, maximumAge: 600000 });
}

async function reverseGeocode(lat, lng) {
    try {
        const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=10&addressdetails=1`);
        const g = await r.json();
        const a = g.address || {};
        return [a.city || a.town || a.village || a.state, a.country].filter(Boolean).join(', ');
    } catch { return null; }
}

function showLocation() {
    const date = new Date().toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long' });
    const c = App.coords;
    const place = c ? (c.city || `${c.lat.toFixed(2)}, ${c.lng.toFixed(2)}`) : 'New Delhi (default — set your city in ⚙️ Settings)';
    $('dateLocDisplay').textContent = `📍 ${place} • ${date}`;
}

function timingQuery(extra = {}) {
    const q = new URLSearchParams({ tz: tz(), method: App.settings.method, madhab: App.settings.madhab, ...extra });
    if (App.coords) { q.set('lat', App.coords.lat); q.set('lng', App.coords.lng); }
    return q.toString();
}

// ── Timings ──
async function fetchTimings() {
    try {
        App.times = await api(`/api/timings?${timingQuery()}`);
        renderTimings();
        startCountdown();
        scheduleNotifications();
        renderPrayers();
        if (typeof updateQibla === 'function') updateQibla();
    } catch (e) {
        console.error('Timings error', e);
    }
}

function renderTimings() {
    const t = App.times.iso || {};
    ['sunrise', 'dhuhr', 'maghrib', 'midnight', 'lastThird'].forEach(k => ($(`time-${k}`).textContent = fmtTime(t[k])));
}

// ── Countdown ──
function startCountdown() {
    clearInterval(window.clockInterval);
    const tick = () => {
        const iso = App.times.iso;
        if (!iso) return;
        const now = Date.now();
        let next = PRAYERS_DEF.find(p => new Date(iso[p.key]).getTime() > now);
        let target = next ? new Date(iso[next.key]) : new Date(iso.nextFajr);
        const label = next ? next.name : 'Fajr (Tomorrow)';

        // Refresh at midnight so a new day loads
        if (App.times.meta && App.times.meta.date !== todayKey() && new Date().getHours() < 1) {
            clearInterval(window.clockInterval);
            if (App.viewDate === App.times.meta.date) App.viewDate = todayKey();
            return fetchTimings();
        }

        document.querySelectorAll('.prayer-card').forEach(c => c.classList.remove('upcoming'));
        if (next && App.viewDate === todayKey()) {
            const card = $('card-' + next.key);
            if (card && !isDone(Store.day(todayKey()).prayers[next.key])) card.classList.add('upcoming');
        }

        const diff = Math.max(0, target - now);
        const h = Math.floor(diff / 3600000), m = Math.floor((diff % 3600000) / 60000), s = Math.floor((diff % 60000) / 1000);
        $('nextPrayerName').textContent = `Next Prayer: ${label} · ${fmtTime(target.toISOString())}`;
        $('countdownTimer').textContent = `${pad(h)}:${pad(m)}:${pad(s)}`;

        // Current window
        const passed = PRAYERS_DEF.filter(p => new Date(iso[p.key]).getTime() <= now);
        const cur = passed[passed.length - 1];
        let win = '';
        if (cur) {
            win = `Current: ${cur.name} time`;
            if (cur.key === 'fajr' && now > new Date(iso.sunrise).getTime()) win = 'Fajr time has ended (sunrise passed)';
        } else win = 'Before Fajr — the last third of the night is the best time for Tahajjud';
        $('currentWindow').textContent = win;
    };
    tick();
    window.clockInterval = setInterval(tick, 1000);
}

// ── Date navigation ──
function setViewDate(k) {
    if (k > todayKey()) return;
    App.viewDate = k;
    const isToday = k === todayKey();
    $('viewDateLabel').textContent = isToday ? 'Today'
        : keyToDate(k).toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
    $('btnNextDay').disabled = isToday;
    $('btnToday').style.display = isToday ? 'none' : '';
    $('progressTitle').textContent = isToday ? "Today's Progress" : 'Progress for this day';
    renderPrayers();
    renderHabits();
}
function shiftViewDate(n) { setViewDate(addDays(App.viewDate, n)); }

// ── Prayer cards ──
function renderPrayers() {
    const grid = $('prayerGrid');
    if (!grid || !App.viewDate) return;
    const isToday = App.viewDate === todayKey();
    const day = Store.day(App.viewDate);
    const iso = App.times.iso || {};
    grid.innerHTML = '';

    PRAYERS_DEF.forEach(p => {
        const status = normStatus(day.prayers[p.key]);
        const card = document.createElement('div');
        card.className = `prayer-card${isDone(status) ? ' done' : ''}${status === 'missed' ? ' missed' : ''}`;
        card.id = `card-${p.key}`;
        card.innerHTML = `
            <h3><span>${p.name}</span><span class="ar-name">${p.arabic}</span></h3>
            <div class="time">${isToday ? fmtTime(iso[p.key]) : '—'}</div>
            <p class="sub-text">${p.note}</p>
            <div class="check-container status-row" role="group" aria-label="${p.name} status">
                ${STATUSES.map(s => `
                    <button class="status-btn s-${s.key}${status === s.key ? ' active' : ''}" title="${s.label}"
                        aria-pressed="${status === s.key}"
                        onclick="setPrayerStatus('${p.key}','${s.key}')">
                        <span>${s.icon}</span><small>${s.label}</small>
                    </button>`).join('')}
            </div>`;
        grid.appendChild(card);
    });
    updateProgressBarUI();
}

async function setPrayerStatus(key, status) {
    const dk = App.viewDate;
    const current = normStatus(Store.day(dk).prayers[key]);
    const next = current === status ? false : status;
    if (status === 'missed' && next) {
        // Offer to add it to the Qaza counter
        setTimeout(() => toast('Marked missed — added to your Qaza tracker'), 50);
        changeQaza(key, 1, true);
    } else if (current === 'missed') {
        changeQaza(key, -1, true);
    }
    try {
        await Store.setPrayer(dk, key, next);
    } catch (e) { toast(e.message); }
    renderPrayers();
    refreshStats();
    if (next && next !== 'missed' && dayCount(dk) === 5) celebrate();
}

function updateProgressBarUI() {
    const done = dayCount(App.viewDate);
    $('progressLabel').textContent = `${done} / 5 Completed`;
    $('progressFill').style.width = `${(done / 5) * 100}%`;
}

function celebrate() {
    toast('MashaAllah! All 5 prayers done 🌟');
    const el = document.createElement('div');
    el.className = 'confetti';
    el.innerHTML = Array.from({ length: 24 }, (_, i) => `<i style="left:${Math.random() * 100}%;animation-delay:${Math.random() * 0.6}s;background:hsl(${(i * 37) % 360} 70% 55%)"></i>`).join('');
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 2600);
}

// ── Habits ──
function renderHabits() {
    const day = Store.day(App.viewDate);
    $('habitsGrid').innerHTML = HABITS.map(h => `
        <button class="habit-btn${day.extras[h.key] ? ' on' : ''}" aria-pressed="${!!day.extras[h.key]}" onclick="toggleHabit('${h.key}')">
            <span>${h.icon}</span>${h.label}
        </button>`).join('');
    $('quranPages').textContent = day.extras.quranPages || 0;
    $('dayNote').value = day.extras.note || '';
}
async function toggleHabit(key) {
    const day = Store.day(App.viewDate);
    try { await Store.setExtra(App.viewDate, key, !day.extras[key]); } catch (e) { toast(e.message); }
    renderHabits();
    renderBadgesIfVisible();
}
let pagesTimer;
function changeQuranPages(n) {
    const day = Store.day(App.viewDate);
    const v = Math.max(0, Math.min(604, (day.extras.quranPages || 0) + n));
    day.extras.quranPages = v;
    $('quranPages').textContent = v;
    clearTimeout(pagesTimer);
    const dk = App.viewDate;
    pagesTimer = setTimeout(() => Store.setExtra(dk, 'quranPages', v).catch(e => toast(e.message)), 600);
}
function saveNote() {
    Store.setExtra(App.viewDate, 'note', $('dayNote').value.slice(0, 500)).then(() => toast('Note saved')).catch(e => toast(e.message));
}

// ── Dashboard analytics ──
function refreshStats() {
    const s = computeStats();
    $('analytics-total-prayers').textContent = `${s.total} Prayers`;
    $('analytics-total-days').textContent = `${s.days} Days`;
    $('analytics-efficiency').textContent = `${s.consistency}%`;
    $('analytics-streak').textContent = `${s.current} Day${s.current === 1 ? '' : 's'}`;
    $('analytics-best').textContent = `${s.best} Day${s.best === 1 ? '' : 's'}`;
    $('analytics-jamaat').textContent = `${s.jamaatRate}%`;
    renderBadgesIfVisible();
}
function renderBadgesIfVisible() {
    if (location.hash === '#insights' && typeof renderInsights === 'function') renderInsights();
}

// ── Browser notifications ──
let notifyTimers = [];
function scheduleNotifications() {
    notifyTimers.forEach(clearTimeout);
    notifyTimers = [];
    if (!App.settings.notify || !('Notification' in window) || Notification.permission !== 'granted') return;
    const iso = App.times.iso || {};
    const offset = (parseInt(App.settings.notifyOffset, 10) || 0) * 60000;
    PRAYERS_DEF.forEach(p => {
        const at = new Date(iso[p.key]).getTime() - offset;
        const wait = at - Date.now();
        if (wait > 0 && wait < 864e5) {
            notifyTimers.push(setTimeout(() => {
                const body = offset ? `${p.name} begins in ${offset / 60000} minutes (${fmtTime(iso[p.key])}).` : `It is time for ${p.name} (${fmtTime(iso[p.key])}).`;
                showNotification(`🕌 ${p.name}`, body);
                if (App.settings.sound) chime();
            }, wait));
        }
    });
}
async function showNotification(title, body) {
    try {
        const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
        if (reg) return reg.showNotification(title, { body, icon: 'icons/icon.svg', tag: title });
        new Notification(title, { body, icon: 'icons/icon.svg' });
    } catch { toast(`${title} — ${body}`); }
}
function chime() {
    try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        [523.25, 659.25, 783.99].forEach((f, i) => {
            const o = ctx.createOscillator(), g = ctx.createGain();
            o.type = 'sine'; o.frequency.value = f;
            g.gain.setValueAtTime(0.0001, ctx.currentTime + i * 0.25);
            g.gain.exponentialRampToValueAtTime(0.2, ctx.currentTime + i * 0.25 + 0.05);
            g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.25 + 1.2);
            o.connect(g).connect(ctx.destination);
            o.start(ctx.currentTime + i * 0.25); o.stop(ctx.currentTime + i * 0.25 + 1.3);
        });
    } catch {}
}

// ── Hijri date + daily hadith ──
function setHijriDate() {
    try {
        const f = new Intl.DateTimeFormat('en-TN-u-ca-islamic', { day: 'numeric', month: 'long', year: 'numeric' });
        $('hijriDate').textContent = `🌙 ${f.format(new Date())}`.replace(/ AH$/, '') + ' AH';
    } catch { $('hijriDate').textContent = '🌙 Islamic calendar'; }
}
async function loadDailyHadith() {
    try {
        const h = await api('/api/hadith?daily=1');
        $('dailyHadithArabic').textContent = h.arabic;
        $('dailyHadithText').textContent = `"${h.text}"`;
        $('dailyHadithSource').textContent = `— ${h.source}`;
    } catch {}
}
