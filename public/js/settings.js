// ═══ SETTINGS: method, madhab, clock, location, theme, notifications, WhatsApp ═══

let pendingLocation;

async function openSettings() {
    const s = App.settings;
    if (!$('setMethod').options.length) {
        try {
            const methods = await api('/api/methods');
            $('setMethod').innerHTML = Object.entries(methods).map(([k, v]) => `<option value="${k}">${escapeHtml(v)}</option>`).join('');
        } catch {}
    }
    $('setMethod').value = s.method; $('setMadhab').value = s.madhab; $('setClock').value = s.clock;
    $('setTheme').value = s.theme; $('setNotify').checked = s.notify; $('setNotifyOffset').value = String(s.notifyOffset);
    $('setSound').checked = s.sound;
    pendingLocation = undefined;
    $('cityResults').innerHTML = '';
    $('currentLoc').textContent = App.coords ? `Current: ${App.coords.city || `${App.coords.lat.toFixed(3)}, ${App.coords.lng.toFixed(3)}`}${s.location ? ' (saved)' : ' (GPS)'}` : 'Current: default (New Delhi)';
    $('settingsModal').style.display = 'flex';
    renderWaSettings();
}
function closeSettings() { $('settingsModal').style.display = 'none'; }

async function searchCity() {
    const q = $('citySearch').value.trim();
    if (!q) return;
    $('cityResults').innerHTML = '<p class="muted small">Searching...</p>';
    try {
        const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=5&q=${encodeURIComponent(q)}`);
        const list = await r.json();
        $('cityResults').innerHTML = list.map((c, i) => `<button class="city-opt" data-i="${i}">${escapeHtml(c.display_name)}</button>`).join('') || '<p class="muted small">No results.</p>';
        $('cityResults').querySelectorAll('.city-opt').forEach(b => b.onclick = () => {
            const c = list[b.dataset.i];
            pendingLocation = { lat: +c.lat, lng: +c.lon, city: c.display_name.split(',').slice(0, 2).join(',').trim() };
            $('currentLoc').textContent = `Selected: ${pendingLocation.city} — press Save`;
            $('cityResults').innerHTML = '';
        });
    } catch { $('cityResults').innerHTML = '<p class="muted small">Search failed.</p>'; }
}
function useGps() {
    pendingLocation = null; // null = forget saved city, use GPS
    $('currentLoc').textContent = 'Will use GPS — press Save';
}

async function saveSettings() {
    const s = App.settings;
    const before = JSON.stringify([s.method, s.madhab, s.location]);
    s.method = $('setMethod').value || s.method;
    s.madhab = $('setMadhab').value;
    s.clock = $('setClock').value;
    s.theme = $('setTheme').value;
    s.notifyOffset = parseInt($('setNotifyOffset').value, 10) || 0;
    s.sound = $('setSound').checked;
    if (pendingLocation !== undefined) s.location = pendingLocation;

    const wantNotify = $('setNotify').checked;
    if (wantNotify && 'Notification' in window && Notification.permission !== 'granted') {
        const p = await Notification.requestPermission();
        if (p !== 'granted') toast('Notifications are blocked in your browser settings.');
        s.notify = p === 'granted';
    } else s.notify = wantNotify;

    persistSettings();
    applyTheme();
    closeSettings();
    if (JSON.stringify([s.method, s.madhab, s.location]) !== before) {
        if (s.location) { App.coords = s.location; showLocation(); fetchTimings(); }
        else initLocation();
    } else {
        renderTimings(); renderPrayers(); scheduleNotifications();
    }
    if (location.hash === '#tools') renderTimetable();
    toast('Settings saved');
}

function applyTheme() {
    const t = App.settings.theme;
    if (t === 'auto') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', t);
}

// ── WhatsApp reminders (per user) ──
async function renderWaSettings() {
    const body = $('waSettingsBody');
    let cfg;
    try { cfg = await api('/api/whatsapp/config'); } catch { cfg = { enabled: false }; }
    if (!cfg.enabled) { $('waSettings').style.display = 'none'; return; }
    $('waSettings').style.display = '';
    if (App.isGuest) { body.innerHTML = 'Create a free account to get prayer reminders on WhatsApp.'; return; }

    const me = await api('/api/whatsapp/me').catch(() => null);
    if (!me || !me.verified) {
        body.innerHTML = `
            <p>Get a WhatsApp message at each prayer time.</p>
            <div class="form-row"><input id="waPhone" placeholder="Number with country code, e.g. 919876543210" value="${escapeHtml(me?.phone || '')}">
            <button class="chip-btn" onclick="waSendCode()">Send code</button></div>
            <div class="form-row" id="waCodeRow" style="${me?.phone ? '' : 'display:none'}"><input id="waCode" placeholder="6-digit code" inputmode="numeric" maxlength="6">
            <button class="chip-btn" onclick="waVerify()">Verify</button></div>`;
        return;
    }
    const pr = me.prayers || {};
    body.innerHTML = `
        <p>✅ Connected: +${escapeHtml(me.phone)}</p>
        <label class="check-line"><input type="checkbox" id="waEnabled" ${me.enabled ? 'checked' : ''}> Send me reminders</label>
        <div class="chip-row">${PRAYERS_DEF.map(p => `<label class="toggle-pill"><input type="checkbox" class="waP" value="${p.key}" ${pr[p.key] !== false ? 'checked' : ''}> ${p.name}</label>`).join('')}</div>
        <div class="form-row"><select id="waOffset">${[0, 5, 10, 15, 30].map(o => `<option value="${o}" ${me.offset === o ? 'selected' : ''}>${o ? o + ' min before' : 'At prayer time'}</option>`).join('')}</select>
        <label class="check-line"><input type="checkbox" id="waHadith" ${me.dailyHadith ? 'checked' : ''}> Daily hadith (7 AM)</label></div>
        <p class="muted small">Times use your current location and method (${escapeHtml(App.coords?.city || 'default')}).</p>
        <div class="form-row"><button class="chip-btn" onclick="waSavePrefs()">Save WhatsApp settings</button>
        <button class="chip-btn danger" onclick="waRemove()">Remove number</button></div>`;
}
async function waSendCode() {
    try { await api('/api/whatsapp/subscribe', { method: 'POST', body: { phone: $('waPhone').value } }); $('waCodeRow').style.display = ''; toast('Code sent on WhatsApp'); }
    catch (e) { toast(e.message); }
}
async function waVerify() {
    try {
        await api('/api/whatsapp/verify', { method: 'POST', body: { code: $('waCode').value } });
        await waSavePrefs(true);
        toast('WhatsApp connected ✅');
        renderWaSettings();
    } catch (e) { toast(e.message); }
}
async function waSavePrefs(defaults) {
    const prayers = {};
    if (defaults === true) PRAYER_KEYS.forEach(k => (prayers[k] = true));
    else document.querySelectorAll('.waP').forEach(c => (prayers[c.value] = c.checked));
    try {
        await api('/api/whatsapp/preferences', { method: 'POST', body: {
            enabled: defaults === true ? true : $('waEnabled').checked,
            offset: defaults === true ? 0 : $('waOffset').value,
            dailyHadith: defaults === true ? false : $('waHadith').checked,
            prayers, lat: App.coords?.lat, lng: App.coords?.lng, city: App.coords?.city || '',
            tz: tz(), method: App.settings.method, madhab: App.settings.madhab,
        } });
        if (defaults !== true) toast('WhatsApp settings saved');
    } catch (e) { toast(e.message); }
}
async function waRemove() {
    if (!confirm('Stop WhatsApp reminders and remove your number?')) return;
    await api('/api/whatsapp/me', { method: 'DELETE' }).catch(e => toast(e.message));
    renderWaSettings();
}
