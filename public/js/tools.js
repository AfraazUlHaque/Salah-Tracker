// ═══ TOOLS: Qibla, Tasbih, Qaza tracker, Monthly timetable ═══

// ── Qibla ──
let heading = null;
function updateQibla() {
    const q = App.times.qibla;
    if (q == null) return;
    $('qiblaDeg').textContent = `${Math.round(q)}°`;
    rotateCompass();
}
function rotateCompass() {
    const q = App.times.qibla || 0;
    // With a live heading the dial turns so N points north; otherwise N is at the top.
    const dialRot = heading != null ? -heading : 0;
    $('compassDial').style.transform = `rotate(${dialRot}deg)`;
    $('qiblaNeedle').style.transform = `rotate(${q}deg)`;
    if (heading != null) {
        const off = Math.abs(((q - heading + 540) % 360) - 180);
        $('compass').classList.toggle('aligned', off < 5);
        $('qiblaHint').textContent = off < 5 ? '✅ You are facing the Qibla' : `Turn ${Math.round(off)}° to face the Qibla`;
    }
}
async function enableCompass() {
    try {
        if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
            const r = await DeviceOrientationEvent.requestPermission();
            if (r !== 'granted') return toast('Compass permission was denied.');
        }
        const handler = (e) => {
            const h = e.webkitCompassHeading != null ? e.webkitCompassHeading : (e.absolute && e.alpha != null ? 360 - e.alpha : null);
            if (h == null) return;
            heading = h;
            rotateCompass();
        };
        window.addEventListener('deviceorientationabsolute', handler, true);
        window.addEventListener('deviceorientation', handler, true);
        toast('Compass on — hold your phone flat');
        setTimeout(() => { if (heading == null) $('qiblaHint').textContent = 'No compass sensor found. Use the degrees above with any compass.'; }, 3000);
    } catch { toast('Compass is not available on this device.'); }
}

// ── Tasbih ──
const DHIKR = [
    { id: 'subhanallah', name: 'SubhanAllah', arabic: 'سُبْحَانَ اللّٰهِ', target: 33 },
    { id: 'alhamdulillah', name: 'Alhamdulillah', arabic: 'اَلْحَمْدُ لِلّٰهِ', target: 33 },
    { id: 'allahuakbar', name: 'Allahu Akbar', arabic: 'اَللّٰهُ أَكْبَرُ', target: 34 },
    { id: 'tahlil', name: 'La ilaha illallah', arabic: 'لَا إِلٰهَ إِلَّا اللّٰهُ', target: 100 },
    { id: 'istighfar', name: 'Astaghfirullah', arabic: 'أَسْتَغْفِرُ اللّٰهَ', target: 100 },
    { id: 'durood', name: 'Durood Shareef', arabic: 'اَللّٰهُمَّ صَلِّ عَلٰى مُحَمَّدٍ', target: 100 },
    { id: 'subhanallahwabihamdihi', name: 'SubhanAllahi wa bihamdihi', arabic: 'سُبْحَانَ اللّٰهِ وَبِحَمْدِهِ', target: 100 },
    { id: 'free', name: 'Free count', arabic: '', target: 0 },
];
let tasbih = { id: 'subhanallah', count: 0, day: todayKey(), today: 0 };
function initTasbih() {
    try { tasbih = { ...tasbih, ...JSON.parse(localStorage.getItem('salah_tasbih') || '{}') }; } catch {}
    if (tasbih.day !== todayKey()) { tasbih.day = todayKey(); tasbih.today = 0; }
    $('dhikrSelect').innerHTML = DHIKR.map(d => `<option value="${d.id}">${d.name}${d.target ? ` (${d.target})` : ''}</option>`).join('');
    $('dhikrSelect').value = tasbih.id;
    renderTasbih();
}
function currentDhikr() { return DHIKR.find(d => d.id === tasbih.id) || DHIKR[0]; }
function renderTasbih() {
    const d = currentDhikr();
    $('dhikrArabic').textContent = d.arabic;
    $('tasbihCount').textContent = tasbih.count;
    $('tasbihTarget').textContent = d.target ? `/ ${d.target}` : '';
    $('tasbihToday').textContent = tasbih.today;
    $('tasbihBtn').classList.toggle('complete', !!d.target && tasbih.count >= d.target);
    localStorage.setItem('salah_tasbih', JSON.stringify(tasbih));
}
function tasbihTap() {
    const d = currentDhikr();
    tasbih.count++; tasbih.today++;
    const vib = $('tasbihVibrate').checked && navigator.vibrate;
    if (d.target && tasbih.count === d.target) { if (vib) navigator.vibrate([80, 60, 80]); toast(`${d.name} × ${d.target} complete`); }
    else if (vib) navigator.vibrate(15);
    renderTasbih();
}
function tasbihReset() { tasbih.count = 0; renderTasbih(); }
function selectDhikr() { tasbih.id = $('dhikrSelect').value; tasbih.count = 0; renderTasbih(); }

// ── Qaza tracker ──
const QAZA_KEYS = [...PRAYER_KEYS, 'witr'];
let qaza = {};
let qazaLoaded = false;
async function loadQaza() {
    try { qaza = await Store.getQaza(); qazaLoaded = true; } catch { qaza = {}; }
    renderQaza();
}
function renderQaza() {
    $('qazaList').innerHTML = QAZA_KEYS.map(k => `
        <div class="qaza-row">
            <span>${k === 'witr' ? 'Witr' : PRAYERS_DEF.find(p => p.key === k).name}</span>
            <div class="stepper">
                <button onclick="changeQaza('${k}', -1)" title="I made one up" aria-label="Made up one ${k}">−</button>
                <strong>${qaza[k] || 0}</strong>
                <button onclick="changeQaza('${k}', 1)" aria-label="Add one owed ${k}">+</button>
            </div>
        </div>`).join('');
    $('qazaTotal').textContent = QAZA_KEYS.reduce((a, k) => a + (qaza[k] || 0), 0);
    $('qazaMade').textContent = qaza.madeUp || 0;
}
let qazaSave;
async function changeQaza(k, n, silent) {
    if (!qazaLoaded) await loadQaza(); // never overwrite saved counts with an empty object
    if (!qazaLoaded) return;
    const before = qaza[k] || 0;
    qaza[k] = Math.max(0, before + n);
    if (n < 0 && before > 0 && !silent) qaza.madeUp = (qaza.madeUp || 0) + 1;
    renderQaza();
    clearTimeout(qazaSave);
    qazaSave = setTimeout(() => Store.setQaza(qaza).catch(e => toast(e.message)), 500);
}

// ── Monthly timetable ──
let tt = { y: new Date().getFullYear(), m: new Date().getMonth() + 1 };
function shiftTimetable(n) {
    tt.m += n;
    if (tt.m < 1) { tt.m = 12; tt.y--; }
    if (tt.m > 12) { tt.m = 1; tt.y++; }
    renderTimetable();
}
async function renderTimetable() {
    $('ttLabel').textContent = new Date(tt.y, tt.m - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    try {
        const data = await api(`/api/timings/month?${timingQuery({ year: tt.y, month: tt.m })}`);
        const conv = (s) => {
            if (App.settings.clock !== '24' || !s || s.startsWith('--')) return s;
            const [t, ap] = s.split(' '); let [h, m] = t.split(':').map(Number);
            if (ap === 'PM' && h !== 12) h += 12; if (ap === 'AM' && h === 12) h = 0;
            return `${pad(h)}:${pad(m)}`;
        };
        const now = new Date();
        $('timetable').innerHTML = `<thead><tr><th>Date</th><th>Fajr</th><th>Sunrise</th><th>Dhuhr</th><th>Asr</th><th>Maghrib</th><th>Isha</th></tr></thead>
            <tbody>${data.days.map(d => {
                const isToday = tt.y === now.getFullYear() && tt.m === now.getMonth() + 1 && d.day === now.getDate();
                const label = new Date(tt.y, tt.m - 1, d.day).toLocaleDateString('en-US', { weekday: 'short', day: 'numeric' });
                return `<tr class="${isToday ? 'today' : ''}"><td>${label}</td>${['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'].map(k => `<td>${conv(d[k])}</td>`).join('')}</tr>`;
            }).join('')}</tbody>`;
    } catch (e) { $('timetable').innerHTML = `<tr><td>${escapeHtml(e.message)}</td></tr>`; }
}
