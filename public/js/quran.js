// ═══ QURAN READER — IndoPak script, Urdu / Hindi / English, Alafasy audio (data: api.quran.com) ═══

const QAPI = 'https://api.quran.com/api/v4';
const AUDIO_BASE = 'https://verses.quran.com/';
const TR = { ur: 234, hi: 122, en: 20 };
const PARA_NAMES = ['Alif Lam Meem', 'Sayaqool', 'Tilkal Rusul', 'Lan Tana Loo', 'Wal Mohsanat', 'La Yuhibbullah', 'Wa Iza Samiu',
    'Wa Lau Annana', 'Qalal Malao', "Wa A'lamu", 'Yatazeroon', 'Wa Mamin Daabbah', 'Wa Ma Ubarrio', 'Rubama', 'Subhanallazi',
    'Qal Alam', 'Iqtaraba', 'Qad Aflaha', 'Wa Qalallazina', "A'man Khalaq", 'Utlu Ma Oohi', 'Wa Manyaqnut', 'Wa Mali',
    'Faman Azlam', 'Ilaihi Yuraddu', 'Ha Meem', 'Qala Fama Khatbukum', 'Qad Sami Allah', 'Tabarakallazi', "Amma Yatasa'aloon"];

const Q = { chapters: [], tab: 'surah', src: null, page: 1, totalPages: 1, verses: [], playing: -1, loaded: false };

const toUrduDigits = (n) => String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);
const stripTags = (html) => { const d = document.createElement('div'); d.innerHTML = String(html).replace(/<sup[^>]*>.*?<\/sup>/g, ''); return d.textContent; };

function quranPrefs() {
    try { return { ur: true, hi: false, en: true, size: '2.1', ...JSON.parse(localStorage.getItem('salah_quran_prefs') || '{}') }; }
    catch { return { ur: true, hi: false, en: true, size: '2.1' }; }
}
function applyQuranPrefsToUI() {
    const p = quranPrefs();
    $('qTrUr').checked = p.ur; $('qTrHi').checked = p.hi; $('qTrEn').checked = p.en; $('qFontSize').value = p.size;
    document.documentElement.style.setProperty('--quran-size', p.size + 'rem');
}
function quranPrefsChanged() {
    const p = { ur: $('qTrUr').checked, hi: $('qTrHi').checked, en: $('qTrEn').checked, size: $('qFontSize').value };
    localStorage.setItem('salah_quran_prefs', JSON.stringify(p));
    document.documentElement.style.setProperty('--quran-size', p.size + 'rem');
    if (Q.src) openSource(Q.src, Q.scrollTo);
}

async function initQuran() {
    applyQuranPrefsToUI();
    if (Q.loaded) return renderResume();
    try {
        const cached = JSON.parse(localStorage.getItem('salah_quran_chapters') || 'null');
        Q.chapters = cached || (await (await fetch(`${QAPI}/chapters?language=en`)).json()).chapters;
        if (!cached) localStorage.setItem('salah_quran_chapters', JSON.stringify(Q.chapters));
        Q.loaded = true;
        renderSurahList();
        renderResume();
    } catch {
        $('surahList').innerHTML = '<p class="muted">Could not load the Quran. Check your internet connection and try again.</p>';
    }
}

function setQuranTab(t) {
    Q.tab = t;
    document.querySelectorAll('[data-qtab]').forEach(b => b.classList.toggle('active', b.dataset.qtab === t));
    $('surahSearch').style.display = t === 'surah' ? '' : 'none';
    renderSurahList();
}

function renderSurahList() {
    const el = $('surahList');
    if (Q.tab === 'juz') {
        el.innerHTML = PARA_NAMES.map((n, i) => `
            <button class="surah-item" onclick="openSource({type:'juz',id:${i + 1}})">
                <span class="s-num">${i + 1}</span>
                <span class="s-name"><b>Para ${i + 1}</b><small>${n}</small></span>
                <span class="s-ar indopak">پارہ ${toUrduDigits(i + 1)}</span>
            </button>`).join('');
        return;
    }
    const q = ($('surahSearch').value || '').toLowerCase().trim();
    const list = Q.chapters.filter(c => !q || String(c.id) === q || c.name_simple.toLowerCase().includes(q)
        || c.translated_name.name.toLowerCase().includes(q) || c.name_arabic.includes(q));
    el.innerHTML = list.map(c => `
        <button class="surah-item" onclick="openSource({type:'chapter',id:${c.id}})">
            <span class="s-num">${c.id}</span>
            <span class="s-name"><b>${c.name_simple}</b><small>${c.translated_name.name} · ${c.verses_count} ayahs · ${c.revelation_place === 'makkah' ? 'Makki' : 'Madani'}</small></span>
            <span class="s-ar">${c.name_arabic}</span>
        </button>`).join('') || '<p class="muted">No surah found.</p>';
}

function renderResume() {
    const last = JSON.parse(localStorage.getItem('salah_quran_last') || 'null');
    const el = $('quranResume');
    if (!last) { el.style.display = 'none'; return; }
    const label = last.src.type === 'juz' ? `Para ${last.src.id}` : (Q.chapters.find(c => c.id === last.src.id)?.name_simple || `Surah ${last.src.id}`);
    el.style.display = '';
    el.innerHTML = `📌 Continue reading <b>${label}</b> · ayah ${last.key} <button class="chip-btn" onclick='openSource(${JSON.stringify(last.src)}, "${last.key}")'>Continue →</button>`;
}

async function openSource(src, scrollTo) {
    stopAudio();
    Q.src = src; Q.page = 1; Q.verses = []; Q.scrollTo = scrollTo;
    $('quranIndex').style.display = 'none';
    $('quranResume').style.display = 'none';
    $('quranReader').style.display = '';
    $('ayahList').innerHTML = '<p class="muted center">Loading...</p>';
    const ch = src.type === 'chapter' ? Q.chapters.find(c => c.id === src.id) : null;
    $('readerTitle').innerHTML = ch
        ? `<b>${ch.id}. ${ch.name_simple}</b> <span class="s-ar">${ch.name_arabic}</span><small>${ch.translated_name.name} · ${ch.verses_count} ayahs</small>`
        : `<b>Para ${src.id}</b> <span class="s-ar indopak">${PARA_NAMES[src.id - 1]}</span>`;
    $('bismillah').style.display = (ch && ch.bismillah_pre) ? '' : 'none';
    $('btnPrevSurah').disabled = src.id <= 1;
    $('btnNextSurah').disabled = src.id >= (src.type === 'juz' ? 30 : 114);
    window.scrollTo({ top: 0 });
    await loadAyahPage(true);
    // Load further pages until the bookmarked ayah is present
    while (scrollTo && !Q.verses.some(v => v.verse_key === scrollTo) && Q.page < Q.totalPages) { Q.page++; await loadAyahPage(false); }
    if (scrollTo) setTimeout(() => document.getElementById('ayah-' + scrollTo)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 150);
}

async function loadAyahPage(reset) {
    const p = quranPrefs();
    const tr = [p.ur && TR.ur, p.hi && TR.hi, p.en && TR.en].filter(Boolean).join(',');
    const path = Q.src.type === 'juz' ? `verses/by_juz/${Q.src.id}` : `verses/by_chapter/${Q.src.id}`;
    const url = `${QAPI}/${path}?fields=text_indopak,chapter_id&audio=7&per_page=50&page=${Q.page}${tr ? `&translations=${tr}` : ''}`;
    try {
        const data = await (await fetch(url)).json();
        Q.totalPages = data.pagination.total_pages;
        const start = Q.verses.length;
        Q.verses.push(...data.verses);
        const html = data.verses.map((v, i) => ayahHtml(v, start + i, p)).join('');
        if (reset) $('ayahList').innerHTML = html; else $('ayahList').insertAdjacentHTML('beforeend', html);
        $('btnLoadMore').style.display = Q.page < Q.totalPages ? '' : 'none';
    } catch {
        if (reset) $('ayahList').innerHTML = '<p class="muted center">Could not load ayahs. Check your connection.</p>';
        else toast('Could not load more ayahs');
    }
}
function loadMoreAyahs() { Q.page++; loadAyahPage(false); }

function ayahHtml(v, idx, p) {
    const byRes = Object.fromEntries((v.translations || []).map(t => [t.resource_id, stripTags(t.text)]));
    const chapter = Q.chapters.find(c => c.id === v.chapter_id);
    const surahHeader = (Q.src.type === 'juz' && v.verse_number === 1 && chapter)
        ? `<div class="surah-divider"><b>${chapter.name_simple}</b> <span class="s-ar">${chapter.name_arabic}</span></div>${chapter.bismillah_pre ? '<div class="bismillah indopak">بِسۡمِ اللّٰهِ الرَّحۡمٰنِ الرَّحِيۡمِ</div>' : ''}` : '';
    const bm = bookmarks().includes(v.verse_key);
    return `${surahHeader}
    <div class="ayah" id="ayah-${v.verse_key}" data-idx="${idx}">
        <div class="ayah-tools">
            <span class="ayah-key">${v.verse_key}</span>
            <button class="mini-btn" onclick="playAyah(${idx}, false)" title="Play ayah" aria-label="Play ayah ${v.verse_key}">▶</button>
            <button class="mini-btn${bm ? ' on' : ''}" onclick="toggleBookmark('${v.verse_key}', this)" title="Bookmark" aria-label="Bookmark ${v.verse_key}">🔖</button>
            <button class="mini-btn" onclick="markRead('${v.verse_key}')" title="Save my place" aria-label="Save reading position">📌</button>
            <button class="mini-btn" onclick="copyAyah(${idx})" title="Copy" aria-label="Copy ayah">⧉</button>
        </div>
        <p class="ayah-ar indopak">${escapeHtml(v.text_indopak)} <span class="ayah-end">${toUrduDigits(v.verse_number)}</span></p>
        ${p.ur && byRes[TR.ur] ? `<p class="tr tr-ur" dir="rtl" lang="ur">${escapeHtml(byRes[TR.ur])}</p>` : ''}
        ${p.hi && byRes[TR.hi] ? `<p class="tr tr-hi" lang="hi">${escapeHtml(byRes[TR.hi])}</p>` : ''}
        ${p.en && byRes[TR.en] ? `<p class="tr tr-en" lang="en">${escapeHtml(byRes[TR.en])}</p>` : ''}
    </div>`;
}

function closeReader() {
    stopAudio();
    Q.src = null;
    $('quranReader').style.display = 'none';
    $('quranIndex').style.display = '';
    renderResume();
}
function openPrevNext(n) { if (Q.src) openSource({ type: Q.src.type, id: Q.src.id + n }); }

function markRead(key) {
    localStorage.setItem('salah_quran_last', JSON.stringify({ src: Q.src, key }));
    toast(`Place saved at ${key}`);
}
function bookmarks() { try { return JSON.parse(localStorage.getItem('salah_quran_bookmarks') || '[]'); } catch { return []; } }
function toggleBookmark(key, btn) {
    let b = bookmarks();
    b = b.includes(key) ? b.filter(x => x !== key) : [...b, key];
    localStorage.setItem('salah_quran_bookmarks', JSON.stringify(b));
    btn.classList.toggle('on', b.includes(key));
    toast(b.includes(key) ? 'Bookmarked' : 'Bookmark removed');
}
function copyAyah(i) {
    const v = Q.verses[i];
    const tr = (v.translations || []).map(t => stripTags(t.text)).join('\n');
    navigator.clipboard?.writeText(`${v.text_indopak}\n${tr}\n— Quran ${v.verse_key}`).then(() => toast('Copied'));
}

// ── Audio: plays ayah by ayah, highlighting the current one ──
function playAyah(i, continuous) {
    const v = Q.verses[i];
    if (!v || !v.audio) return stopAudio();
    const audio = $('surahAudio');
    Q.playing = i; Q.continuous = continuous;
    document.querySelectorAll('.ayah.playing').forEach(a => a.classList.remove('playing'));
    const el = document.getElementById('ayah-' + v.verse_key);
    el?.classList.add('playing');
    if (continuous) el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    audio.src = AUDIO_BASE + v.audio.url;
    audio.play().catch(() => toast('Tap play again to start audio'));
    $('btnPlaySurah').textContent = '⏸ Stop';
    localStorage.setItem('salah_quran_last', JSON.stringify({ src: Q.src, key: v.verse_key }));
}
function stopAudio() {
    const audio = $('surahAudio');
    if (!audio) return;
    audio.pause();
    Q.playing = -1;
    document.querySelectorAll('.ayah.playing').forEach(a => a.classList.remove('playing'));
    $('btnPlaySurah').textContent = '▶ Play';
}
function toggleSurahAudio() {
    if (Q.playing >= 0) return stopAudio();
    playAyah(0, true);
}
document.addEventListener('DOMContentLoaded', () => {
    $('surahAudio').addEventListener('ended', async () => {
        if (!Q.continuous || Q.playing < 0) return stopAudio();
        const next = Q.playing + 1;
        if (next >= Q.verses.length && Q.page < Q.totalPages) { Q.page++; await loadAyahPage(false); }
        if (next < Q.verses.length) playAyah(next, true); else stopAudio();
    });
});
