const adhan = require('adhan');

const DEFAULT = { lat: 28.5616, lng: 77.2802, tz: 'Asia/Kolkata', method: 'Karachi', madhab: 'Hanafi' };

const METHODS = {
    Karachi: 'University of Islamic Sciences, Karachi',
    MuslimWorldLeague: 'Muslim World League',
    Egyptian: 'Egyptian General Authority',
    UmmAlQura: 'Umm al-Qura, Makkah',
    Dubai: 'Dubai',
    Kuwait: 'Kuwait',
    Qatar: 'Qatar',
    Singapore: 'Singapore',
    Turkey: 'Diyanet, Turkey',
    Tehran: 'Tehran',
    NorthAmerica: 'ISNA, North America',
    MoonsightingCommittee: 'Moonsighting Committee',
};

function validTz(tz) {
    try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true; } catch { return false; }
}

function parseOpts(q = {}) {
    const lat = parseFloat(q.lat), lng = parseFloat(q.lng);
    return {
        lat: Number.isFinite(lat) && Math.abs(lat) <= 90 ? lat : DEFAULT.lat,
        lng: Number.isFinite(lng) && Math.abs(lng) <= 180 ? lng : DEFAULT.lng,
        tz: q.tz && validTz(q.tz) ? q.tz : DEFAULT.tz,
        method: METHODS[q.method] ? q.method : DEFAULT.method,
        madhab: q.madhab === 'Shafi' ? 'Shafi' : 'Hanafi',
    };
}

// Today's calendar date (y, m, d) as seen in the given timezone.
function localYmd(tz, date = new Date()) {
    const parts = {};
    new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: 'numeric', day: 'numeric' })
        .formatToParts(date).forEach(p => (parts[p.type] = p.value));
    return { y: +parts.year, m: +parts.month, d: +parts.day };
}

function fmt(t, tz) {
    if (!t || isNaN(t.getTime())) return '--:-- --';
    return t.toLocaleTimeString('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit', hour12: true });
}

function compute(opts, y, m, d) {
    const coords = new adhan.Coordinates(opts.lat, opts.lng);
    const params = adhan.CalculationMethod[opts.method]();
    params.madhab = adhan.Madhab[opts.madhab];
    // adhan reads the date's local y/m/d components, so build it in server-local time.
    return new adhan.PrayerTimes(coords, new Date(y, m - 1, d), params);
}

function dayTimings(opts, ymd) {
    const { y, m, d } = ymd || localYmd(opts.tz);
    const pt = compute(opts, y, m, d);
    const next = new Date(y, m - 1, d + 1);
    const tomorrow = compute(opts, next.getFullYear(), next.getMonth() + 1, next.getDate());

    const nightMs = tomorrow.fajr.getTime() - pt.maghrib.getTime();
    const midnight = new Date(pt.maghrib.getTime() + nightMs / 2);
    const lastThird = new Date(tomorrow.fajr.getTime() - nightMs / 3);

    const raw = {
        fajr: pt.fajr, sunrise: pt.sunrise, dhuhr: pt.dhuhr, asr: pt.asr,
        maghrib: pt.maghrib, isha: pt.isha, midnight, lastThird,
    };
    const out = {};
    for (const [k, v] of Object.entries(raw)) out[k] = fmt(v, opts.tz); // v1-compatible strings
    out.iso = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, v.toISOString()]));
    out.iso.nextFajr = tomorrow.fajr.toISOString();
    out.qibla = adhan.Qibla(new adhan.Coordinates(opts.lat, opts.lng));
    out.meta = { ...opts, date: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` };
    return out;
}

function monthTimings(opts, year, month) {
    const days = new Date(year, month, 0).getDate();
    const rows = [];
    for (let d = 1; d <= days; d++) {
        const pt = compute(opts, year, month, d);
        rows.push({
            day: d,
            fajr: fmt(pt.fajr, opts.tz), sunrise: fmt(pt.sunrise, opts.tz), dhuhr: fmt(pt.dhuhr, opts.tz),
            asr: fmt(pt.asr, opts.tz), maghrib: fmt(pt.maghrib, opts.tz), isha: fmt(pt.isha, opts.tz),
        });
    }
    return rows;
}

module.exports = { METHODS, parseOpts, dayTimings, monthTimings, localYmd };
