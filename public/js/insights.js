// ═══ INSIGHTS: heatmap, charts, badges, history table, export ═══

// Shared hover tooltip for every chart mark (data-tip attribute).
function bindTips(root) {
    const tip = $('vizTip');
    root.querySelectorAll('[data-tip]').forEach(el => {
        const show = (e) => {
            tip.innerHTML = el.dataset.tip;
            tip.classList.add('show');
            const r = el.getBoundingClientRect();
            const x = Math.min(window.innerWidth - tip.offsetWidth - 8, Math.max(8, r.left + r.width / 2 - tip.offsetWidth / 2));
            const y = r.top - tip.offsetHeight - 8;
            tip.style.left = x + 'px';
            tip.style.top = (y < 8 ? r.bottom + 8 : y) + 'px';
        };
        el.addEventListener('mouseenter', show);
        el.addEventListener('focus', show);
        el.addEventListener('mouseleave', () => tip.classList.remove('show'));
        el.addEventListener('blur', () => tip.classList.remove('show'));
    });
}

const fmtDay = (k, opts = { weekday: 'short', day: 'numeric', month: 'short' }) => keyToDate(k).toLocaleDateString('en-US', opts);

function renderInsights() {
    renderHeatmap();
    renderWeekChart();
    renderPerPrayer();
    renderStatusChart();
    renderBadges();
    renderHistoryTable();
}

// ── Heatmap: 26 weeks, columns = weeks, rows = Sun..Sat ──
function renderHeatmap() {
    const el = $('heatmap');
    const today = keyToDate(todayKey());
    const start = new Date(today);
    start.setDate(start.getDate() - 7 * 25 - start.getDay());
    let html = '';
    const months = [];
    for (let w = 0; w < 26; w++) {
        html += '<div class="hm-col">';
        for (let d = 0; d < 7; d++) {
            const day = new Date(start); day.setDate(start.getDate() + w * 7 + d);
            const k = dateKeyOf(day);
            if (d === 0 && day.getDate() <= 7) months.push({ w, label: day.toLocaleDateString('en-US', { month: 'short' }) });
            if (day > today) { html += '<i class="hm-cell future"></i>'; continue; }
            const c = dayCount(k);
            const logged = !!App.history[k] && Object.values(App.history[k].prayers || {}).some(v => v !== false && v != null);
            html += `<button class="hm-cell h${c}" data-tip="<b>${fmtDay(k, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</b><br>${logged ? c + ' / 5 prayers' : 'Not logged'}" aria-label="${k}: ${c} of 5 prayers" onclick="openDay('${k}')"></button>`;
        }
        html += '</div>';
    }
    const monthRow = `<div class="hm-months">${months.map(m => `<span style="grid-column:${m.w + 1}">${m.label}</span>`).join('')}</div>`;
    el.innerHTML = monthRow + `<div class="hm-grid">${html}</div>`;
    bindTips(el);
}

function openDay(k) {
    location.hash = '#home';
    setViewDate(k);
    setTimeout(() => $('prayers').scrollIntoView({ behavior: 'smooth' }), 100);
}

// ── Last 7 days: vertical bars (single series) ──
function renderWeekChart() {
    const el = $('weekChart');
    const days = Array.from({ length: 7 }, (_, i) => addDays(todayKey(), i - 6));
    el.innerHTML = `
        <div class="bc-plot">
            <div class="bc-grid">${[5, 4, 3, 2, 1, 0].map(v => `<div><span>${v}</span></div>`).join('')}</div>
            <div class="bc-bars">
                ${days.map(k => {
                    const c = dayCount(k);
                    return `<div class="bc-slot" tabindex="0" data-tip="<b>${fmtDay(k)}</b><br>${c} / 5 prayers">
                        <div class="bc-bar" style="height:${(c / 5) * 100}%"></div></div>`;
                }).join('')}
            </div>
        </div>
        <div class="bc-labels">${days.map(k => `<span>${k === todayKey() ? 'Today' : fmtDay(k, { weekday: 'short' })}</span>`).join('')}</div>`;
    bindTips(el);
}

function lastNDays(n) { return Array.from({ length: n }, (_, i) => addDays(todayKey(), -i)); }

// ── By prayer (30 days): horizontal bars with direct value labels ──
function renderPerPrayer() {
    const days = lastNDays(30).filter(k => App.history[k] && Object.values(App.history[k].prayers || {}).some(v => v !== false && v != null));
    const el = $('perPrayerChart');
    if (!days.length) { el.innerHTML = '<p class="muted">Log a few days to see which prayer needs attention.</p>'; return; }
    const rows = PRAYERS_DEF.map(p => {
        const done = days.filter(k => isDone(App.history[k].prayers[p.key])).length;
        return { p, done, pct: Math.round((done / days.length) * 100) };
    });
    const weakest = rows.reduce((a, b) => (b.pct < a.pct ? b : a));
    el.innerHTML = rows.map(r => `
        <div class="hb-row" tabindex="0" data-tip="<b>${r.p.name}</b><br>${r.done} of ${days.length} logged days">
            <span class="hb-label">${r.p.name}</span>
            <div class="hb-track"><div class="hb-bar" style="width:${r.pct}%"></div></div>
            <span class="hb-val">${r.pct}%</span>
        </div>`).join('') +
        (weakest.pct < 100 ? `<p class="insight-note">💡 <b>${weakest.p.name}</b> is your most-missed prayer. Try setting a reminder for it.</p>` : '<p class="insight-note">🌟 Every prayer at 100% — MashaAllah!</p>');
    bindTips(el);
}

// ── How you prayed (30 days): one stacked bar, 4 categories, legend + direct labels ──
function renderStatusChart() {
    const cats = [
        { key: 'jamaat', label: '🕌 Jamaat' }, { key: 'ontime', label: '✅ On time' },
        { key: 'late', label: '⏰ Late' }, { key: 'missed', label: '✖ Missed' },
    ];
    const counts = Object.fromEntries(cats.map(c => [c.key, 0]));
    lastNDays(30).forEach(k => {
        const d = App.history[k];
        if (!d) return;
        PRAYER_KEYS.forEach(p => { const s = normStatus(d.prayers?.[p]); if (counts[s] !== undefined) counts[s]++; });
    });
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    const el = $('statusChart');
    if (!total) { el.innerHTML = '<p class="muted">No prayers logged in the last 30 days yet.</p>'; return; }
    el.innerHTML = `
        <div class="stack-bar">${cats.filter(c => counts[c.key]).map((c, i) => {
            const pct = (counts[c.key] / total) * 100;
            return `<div class="stack-seg cat-${c.key}" style="width:${pct}%" tabindex="0" data-tip="<b>${c.label}</b><br>${counts[c.key]} prayers · ${Math.round(pct)}%"></div>`;
        }).join('')}</div>
        <div class="legend">${cats.map(c => `<span><i class="sw cat-${c.key}"></i>${c.label} <b>${counts[c.key]}</b> (${Math.round((counts[c.key] / total) * 100)}%)</span>`).join('')}</div>`;
    bindTips(el);
}

// ── Achievements ──
function badgeDefs(s) {
    const days = Object.values(App.history);
    const extrasCount = (k) => days.filter(d => d.extras && d.extras[k]).length;
    const pages = days.reduce((a, d) => a + ((d.extras && d.extras.quranPages) || 0), 0);
    const fajrJamaat = days.filter(d => normStatus(d.prayers?.fajr) === 'jamaat').length;
    return [
        { icon: '🌱', name: 'First Step', desc: 'Log your first prayer', ok: s.total >= 1 },
        { icon: '⭐', name: 'Full Day', desc: 'Pray all 5 in one day', ok: s.best >= 1 },
        { icon: '🔥', name: '7-Day Streak', desc: 'All 5 prayers for 7 days in a row', ok: s.best >= 7 },
        { icon: '💎', name: '30-Day Streak', desc: 'All 5 prayers for 30 days in a row', ok: s.best >= 30 },
        { icon: '👑', name: '100-Day Streak', desc: '100 days of complete prayers', ok: s.best >= 100 },
        { icon: '📿', name: '100 Prayers', desc: 'Offer 100 prayers', ok: s.total >= 100 },
        { icon: '🏅', name: '1,000 Prayers', desc: 'Offer 1,000 prayers', ok: s.total >= 1000 },
        { icon: '🕌', name: 'Masjid Regular', desc: '50 prayers with Jamaat', ok: s.jamaat >= 50 },
        { icon: '🌄', name: 'Fajr Warrior', desc: 'Fajr with Jamaat 10 times', ok: fajrJamaat >= 10 },
        { icon: '🌌', name: 'Night Worshipper', desc: 'Tahajjud on 10 nights', ok: extrasCount('tahajjud') >= 10 },
        { icon: '📖', name: 'Quran Companion', desc: 'Read 100 pages of Quran', ok: pages >= 100 },
        { icon: '🕋', name: 'Khatam', desc: 'Read 604 pages (a full Quran)', ok: pages >= 604 },
        { icon: '🍽️', name: 'Faster', desc: 'Log 10 fasts', ok: extrasCount('fasting') >= 10 },
        { icon: '🤲', name: 'Generous', desc: 'Give sadaqah on 10 days', ok: extrasCount('sadaqah') >= 10 },
    ];
}
function renderBadges() {
    const list = badgeDefs(computeStats());
    $('badgeCount').textContent = `${list.filter(b => b.ok).length} / ${list.length} unlocked`;
    $('badges').innerHTML = list.map(b => `
        <div class="badge${b.ok ? ' ok' : ''}" title="${escapeHtml(b.desc)}">
            <span class="b-icon">${b.ok ? b.icon : '🔒'}</span>
            <strong>${b.name}</strong><small>${b.desc}</small>
        </div>`).join('');
}

// ── History table (also the accessible table view of the charts) ──
const STATUS_TXT = { jamaat: '🕌 Jamaat', ontime: '✅ On time', late: '⏰ Late', missed: '✖ Missed' };
function sortedLoggedKeys() {
    return Object.keys(App.history).filter(k => /^\d{4}-\d{2}-\d{2}$/.test(k)).sort().reverse();
}
function renderHistoryTable() {
    const keys = sortedLoggedKeys().slice(0, 60);
    $('historyTable').innerHTML = `<thead><tr><th>Date</th>${PRAYERS_DEF.map(p => `<th>${p.name}</th>`).join('')}<th>Total</th><th>Quran pg</th></tr></thead>
        <tbody>${keys.length ? keys.map(k => {
            const d = App.history[k];
            return `<tr onclick="openDay('${k}')"><td>${fmtDay(k, { day: 'numeric', month: 'short', year: 'numeric' })}</td>
                ${PRAYER_KEYS.map(p => `<td>${STATUS_TXT[normStatus(d.prayers?.[p])] || '—'}</td>`).join('')}
                <td><b>${dayCount(k)}/5</b></td><td>${d.extras?.quranPages || 0}</td></tr>`;
        }).join('') : '<tr><td colspan="8" class="muted">No history yet.</td></tr>'}</tbody>`;
}

// ── Export ──
function download(name, text, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function exportCSV() {
    const cols = ['date', ...PRAYER_KEYS, 'total', ...HABITS.map(h => h.key), 'quranPages', 'note'];
    const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = sortedLoggedKeys().reverse().map(k => {
        const d = App.history[k];
        return [k, ...PRAYER_KEYS.map(p => normStatus(d.prayers?.[p]) || ''), dayCount(k),
            ...HABITS.map(h => (d.extras?.[h.key] ? 'yes' : '')), d.extras?.quranPages || 0, d.extras?.note || ''].map(q).join(',');
    });
    download(`salah-history-${todayKey()}.csv`, [cols.join(','), ...rows].join('\n'), 'text/csv');
}
function exportJSON() {
    download(`salah-backup-${todayKey()}.json`, JSON.stringify({ user: App.user, exportedAt: new Date(), history: App.history }, null, 2), 'application/json');
}
