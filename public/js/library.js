// ═══ LIBRARY: Books (curated + uploads), Sahaba stories, Admin panel ═══

const Lib = { books: null, cat: 'All', sahaba: null, tag: 'All' };

// ── Books ──
async function initBooks() {
    if (!Lib.books) {
        try { Lib.books = await api('/api/books'); }
        catch { $('curatedBooks').innerHTML = '<p class="muted">Could not load the library.</p>'; return; }
    }
    const cats = ['All', ...new Set([...Lib.books.uploads, ...Lib.books.curated].map(b => b.category).filter(Boolean))];
    $('bookCats').innerHTML = cats.map(c => `<button class="chip${c === Lib.cat ? ' active' : ''}" onclick="Lib.cat='${escapeHtml(c).replace(/'/g, "\\'")}';initBooks()">${escapeHtml(c)}</button>`).join('');
    renderBooks();
}
function bookMatches(b) {
    const q = ($('bookSearch').value || '').toLowerCase().trim();
    return (Lib.cat === 'All' || b.category === Lib.cat)
        && (!q || `${b.title} ${b.author} ${b.description}`.toLowerCase().includes(q));
}
function bookCard(b, uploaded) {
    const action = uploaded
        ? `<button class="btn-premium-action small" onclick="openPdf('${b.id}', '${escapeHtml(b.title).replace(/'/g, "\\'")}')">📖 Read</button>`
        : `<a class="btn-premium-action small" href="${escapeHtml(b.url)}" target="_blank" rel="noopener">Read online ↗</a>`;
    return `<div class="book-card">
        <div class="book-spine">${escapeHtml(b.title.slice(0, 1))}</div>
        <div class="book-body">
            <span class="book-cat">${escapeHtml(b.category || '')}${b.lang ? ' · ' + escapeHtml(b.lang) : ''}</span>
            <h4>${escapeHtml(b.title)}</h4>
            <p class="muted small">${escapeHtml(b.author || '')}</p>
            <p class="small">${escapeHtml(b.description || '')}</p>
            ${action}
        </div></div>`;
}
function renderBooks() {
    if (!Lib.books) return;
    const up = Lib.books.uploads.filter(bookMatches);
    const cur = Lib.books.curated.filter(bookMatches);
    $('uploadsTitle').style.display = Lib.books.uploads.length ? '' : 'none';
    $('uploadedBooks').innerHTML = up.map(b => bookCard(b, true)).join('');
    $('curatedBooks').innerHTML = cur.map(b => bookCard(b, false)).join('') || '<p class="muted">No books match.</p>';
}
function openPdf(id, title) {
    const url = `${BACKEND_URL}/api/books/${encodeURIComponent(id)}/file`;
    $('pdfTitle').textContent = title;
    $('pdfFrame').src = url;
    $('pdfOpenNew').href = url;
    $('pdfViewer').style.display = 'flex';
}
function closePdf() { $('pdfViewer').style.display = 'none'; $('pdfFrame').src = 'about:blank'; }

// ── Sahaba ──
async function initSahaba() {
    if (!Lib.sahaba) {
        try { Lib.sahaba = await api('/api/sahaba'); }
        catch { $('sahabaList').innerHTML = '<p class="muted">Could not load stories.</p>'; return; }
    }
    const tags = ['All', ...new Set(Lib.sahaba.flatMap(s => s.tags))];
    $('sahabaTags').innerHTML = tags.map(t => `<button class="chip${t === Lib.tag ? ' active' : ''}" onclick="Lib.tag='${t.replace(/'/g, "\\'")}';initSahaba()">${escapeHtml(t)}</button>`).join('');
    renderSahaba();
}
function renderSahaba() {
    if (!Lib.sahaba) return;
    const q = ($('sahabaSearch').value || '').toLowerCase().trim();
    const list = Lib.sahaba.filter(s => (Lib.tag === 'All' || s.tags.includes(Lib.tag))
        && (!q || `${s.name} ${s.title} ${s.summary}`.toLowerCase().includes(q)));
    $('sahabaStory').style.display = 'none';
    $('sahabaList').style.display = '';
    $('sahabaList').innerHTML = list.map(s => `
        <button class="sahabi-card" onclick="openStory('${s.id}')">
            <span class="sahabi-icon">${s.icon}</span>
            <span class="sahabi-ar">${escapeHtml(s.arabic)}</span>
            <strong>${escapeHtml(s.name)} <small>رضي الله عنه${/Khadijah|A'ishah|Sumayyah|Umm/.test(s.name) ? 'ا' : ''}</small></strong>
            <span class="sahabi-title">${escapeHtml(s.title)}</span>
            <p class="small muted">${escapeHtml(s.summary)}</p>
        </button>`).join('') || '<p class="muted">No companions match.</p>';
}
function openStory(id) {
    const s = Lib.sahaba.find(x => x.id === id);
    if (!s) return;
    $('sahabaList').style.display = 'none';
    const el = $('sahabaStory');
    el.style.display = '';
    el.innerHTML = `
        <button class="chip-btn" onclick="renderSahaba()">← All companions</button>
        <article class="story">
            <div class="story-head">
                <span class="sahabi-icon big">${s.icon}</span>
                <div><h2>${escapeHtml(s.name)}</h2><p class="sahabi-ar">${escapeHtml(s.arabic)}</p><p class="sahabi-title">${escapeHtml(s.title)}</p></div>
            </div>
            <div class="tag-row">${s.tags.map(t => `<span class="chip">${escapeHtml(t)}</span>`).join('')}</div>
            ${s.story.map(p => `<p>${escapeHtml(p)}</p>`).join('')}
            <div class="lessons"><h4>🌱 Lessons for us</h4><ul>${s.lessons.map(l => `<li>${escapeHtml(l)}</li>`).join('')}</ul></div>
            <div class="sources"><h4>📚 Sources</h4><ul>${s.sources.map(x => `<li>${escapeHtml(x)}</li>`).join('')}</ul>
            <p class="muted small">Hadith numbers follow sunnah.com. These are short retellings — for detail, read the sources or ask a qualified scholar.</p></div>
        </article>`;
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ── Admin ──
async function initAdmin() {
    if (!App.isAdmin) { location.hash = '#home'; return; }
    renderAdminBooks();
    loadWaAdmin();
}
async function renderAdminBooks() {
    Lib.books = await api('/api/books').catch(() => Lib.books);
    $('adminBooks').innerHTML = (Lib.books?.uploads || []).map(b => `
        <div class="admin-item"><span><b>${escapeHtml(b.title)}</b> <small class="muted">${escapeHtml(b.author || '')} · ${b.sizeKb} KB</small></span>
        <button class="chip-btn danger" onclick="deleteBook('${b.id}')">Delete</button></div>`).join('') || '<p class="muted small">No uploaded books yet.</p>';
}
async function uploadBook() {
    const form = $('bookUploadForm');
    $('uploadMsg').textContent = 'Uploading...';
    try {
        await api('/api/admin/books', { method: 'POST', form: new FormData(form) });
        form.reset();
        $('uploadMsg').textContent = '✅ Uploaded';
        Lib.books = null;
        renderAdminBooks();
    } catch (e) { $('uploadMsg').textContent = '❌ ' + e.message; }
}
async function deleteBook(id) {
    if (!confirm('Delete this book for everyone?')) return;
    try { await api(`/api/admin/books/${id}`, { method: 'DELETE' }); Lib.books = null; renderAdminBooks(); toast('Deleted'); }
    catch (e) { toast(e.message); }
}

let waPoll;
async function loadWaAdmin() {
    clearTimeout(waPoll);
    try {
        const s = await api('/api/admin/whatsapp/status');
        const labels = { ready: '🟢 Connected', qr: '🟡 Scan the QR code below with the bot phone (WhatsApp → Linked devices)', starting: '🟡 Starting...',
            stopped: '🔴 Stopped', error: '🔴 Error', disabled: '⚪ Disabled — set WHATSAPP_PROVIDER in the server environment', 'not-configured': '🔴 Cloud API env vars missing' };
        $('waStatus').innerHTML = `Provider: <b>${escapeHtml(s.provider)}</b> · ${labels[s.status] || escapeHtml(s.status)}${s.me ? ` as +${escapeHtml(s.me)}` : ''}${s.error ? `<br><small>${escapeHtml(s.error)}</small>` : ''}`;
        $('waQr').style.display = s.qr ? '' : 'none';
        if (s.qr) $('waQr').src = s.qr;
        if (s.status === 'qr' || s.status === 'starting') waPoll = setTimeout(loadWaAdmin, 4000);
        if (s.provider === 'webjs' && s.status === 'ready') loadWaGroups(); else $('waGroups').innerHTML = '';
    } catch (e) { $('waStatus').textContent = e.message; }
}
async function loadWaGroups() {
    const groups = await api('/api/admin/whatsapp/groups').catch(() => []);
    $('waGroups').innerHTML = groups.map((g, i) => `
        <div class="admin-item wa-group" data-i="${i}">
            <span><b>${escapeHtml(g.name || g.chatId)}</b></span>
            <label class="small"><input type="checkbox" class="g-en" ${g.enabled ? 'checked' : ''}> Prayer reminders</label>
            <label class="small"><input type="checkbox" class="g-had" ${g.dailyHadith ? 'checked' : ''}> Daily hadith at</label>
            <input type="time" class="g-ht" value="${g.hadithTime || '07:00'}">
            <select class="g-off">${[0, 5, 10, 15, 30].map(o => `<option value="${o}" ${(g.offset || 0) === o ? 'selected' : ''}>${o ? o + ' min before' : 'At time'}</option>`).join('')}</select>
            <input class="g-city" placeholder="City label" value="${escapeHtml(g.city || '')}">
            <button class="chip-btn" onclick="saveWaGroup(${i})">Save (uses my location)</button>
        </div>`).join('') || '<p class="muted small">The bot is not in any group yet.</p>';
    Lib.waGroups = groups;
}
async function saveWaGroup(i) {
    const g = Lib.waGroups[i];
    const row = document.querySelector(`.wa-group[data-i="${i}"]`);
    try {
        await api('/api/admin/whatsapp/groups', { method: 'POST', body: {
            chatId: g.chatId, name: g.name,
            enabled: row.querySelector('.g-en').checked, dailyHadith: row.querySelector('.g-had').checked,
            hadithTime: row.querySelector('.g-ht').value, offset: row.querySelector('.g-off').value,
            city: row.querySelector('.g-city').value || App.coords?.city || '',
            lat: App.coords?.lat, lng: App.coords?.lng, tz: tz(), method: App.settings.method, madhab: App.settings.madhab,
        } });
        toast('Group saved');
    } catch (e) { toast(e.message); }
}
async function waTest() {
    try { await api('/api/admin/whatsapp/test', { method: 'POST', body: { to: $('waTestTo').value } }); toast('Test sent'); }
    catch (e) { toast(e.message); }
}
