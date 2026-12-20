// ═══ MAIN: auth, routing, start-up ═══

let authMode = 'LOGIN';

function checkSession() {
    App.token = localStorage.getItem('salah_token');
    const user = localStorage.getItem('salah_user');
    if (user && (App.token || user.startsWith('Guest_'))) {
        App.user = user;
        App.isGuest = !App.token;
        App.isAdmin = localStorage.getItem('salah_admin') === '1';
        $('authModal').style.display = 'none';
        return true;
    }
    // v1 accounts had no token: they need to sign in once more.
    if (user && !App.token) localStorage.removeItem('salah_user');
    $('authModal').style.display = 'flex';
    return false;
}

function toggleAuthMode() {
    $('authError').style.display = 'none';
    authMode = authMode === 'LOGIN' ? 'REGISTER' : 'LOGIN';
    const reg = authMode === 'REGISTER';
    $('authSubTitle').textContent = reg ? 'Create an account to keep your records safe on every device' : 'Sign in to sync your records on every device';
    $('btnAuthAction').textContent = reg ? 'Create Account' : 'Sign In';
    $('authToggleText').textContent = reg ? 'Already have an account?' : 'New to Salah Tracker?';
    $('authLinkToggle').textContent = reg ? 'Sign In' : 'Create an Account';
    $('authPassword').autocomplete = reg ? 'new-password' : 'current-password';
}

async function handleAuthSubmit() {
    const username = $('authUsername').value.trim();
    const password = $('authPassword').value;
    const err = $('authError');
    if (!username || !password) { err.textContent = 'Fields cannot be blank.'; err.style.display = 'block'; return; }
    try {
        const data = await api(authMode === 'LOGIN' ? '/api/auth/login' : '/api/auth/register', { method: 'POST', body: { username, password } });
        const guestHistory = localStorage.getItem(GUEST_KEY);
        localStorage.setItem('salah_token', data.token);
        localStorage.setItem('salah_user', data.username);
        localStorage.setItem('salah_admin', data.isAdmin ? '1' : '0');
        App.token = data.token;
        // Carry guest progress over to the account
        if (guestHistory && guestHistory !== '{}') {
            const records = Object.entries(JSON.parse(guestHistory)).map(([dateKey, d]) => ({ dateKey, ...d }));
            try {
                await api('/api/history/import', { method: 'POST', body: { records } });
                localStorage.removeItem(GUEST_KEY);
            } catch {}
        }
        $('authUsername').value = ''; $('authPassword').value = '';
        startApp();
    } catch (e) {
        err.textContent = e.message === 'Failed to fetch' ? 'Cannot reach the server.' : e.message;
        err.style.display = 'block';
    }
}

function handleGuestSkip() {
    localStorage.setItem('salah_user', `Guest_${Math.floor(1000 + Math.random() * 9000)}`);
    localStorage.removeItem('salah_token');
    startApp();
}

async function handleLogout() {
    if (App.isGuest) {
        // Guests: the button reads "Sign in" and opens the auth card (progress is kept and imported).
        $('authClose').style.display = '';
        $('authModal').style.display = 'flex';
        return;
    }
    try { await api('/api/auth/logout', { method: 'POST' }); } catch {}
    ['salah_token', 'salah_user', 'salah_admin'].forEach(k => localStorage.removeItem(k));
    if (socket) socket.disconnect();
    location.reload();
}

// ── Router ──
const VIEW_ALIASES = { prayers: 'home', hadith: 'community', chat: 'community', '': 'home' };
const viewInit = {
    home: () => {},
    insights: () => renderInsights(),
    quran: () => initQuran(),
    books: () => initBooks(),
    sahaba: () => initSahaba(),
    tools: () => { updateQibla(); loadQaza(); renderTimetable(); },
    community: () => { if (!$('hadithText').dataset.loaded) { loadHadith(); $('hadithText').dataset.loaded = 1; } },
    admin: () => initAdmin(),
};
function route() {
    let v = location.hash.replace('#', '');
    v = VIEW_ALIASES[v] ?? v;
    if (!viewInit[v]) v = 'home';
    document.querySelectorAll('.view').forEach(el => el.classList.toggle('active', el.id === `view-${v}`));
    document.querySelectorAll('.nav-link').forEach(a => a.classList.toggle('active', a.dataset.view === v));
    document.querySelector(`.nav-link[data-view="${v}"]`)?.scrollIntoView({ block: 'nearest', inline: 'center' });
    if (location.hash === '#chat') setTimeout(() => $('chat').scrollIntoView(), 50);
    else window.scrollTo({ top: 0 });
    viewInit[v]();
}

// ── Start-up ──
async function startApp() {
    if (!checkSession()) return;
    $('userGreeting').textContent = App.isGuest ? 'Guest Seeker' : App.user;
    $('btnAccount').textContent = App.isGuest ? 'Sign in' : 'Logout';
    $('btnAccount').classList.toggle('signin', App.isGuest);
    document.querySelectorAll('.admin-only').forEach(el => (el.style.display = App.isAdmin ? '' : 'none'));

    App.viewDate = todayKey();
    try { await Store.loadHistory(); } catch (e) { console.error(e); }
    if (!App.isGuest) {
        api('/api/auth/me').then(me => {
            App.isAdmin = me.isAdmin;
            localStorage.setItem('salah_admin', me.isAdmin ? '1' : '0');
            document.querySelectorAll('.admin-only').forEach(el => (el.style.display = me.isAdmin ? '' : 'none'));
        }).catch(() => {});
    }
    setViewDate(App.viewDate);
    refreshStats();
    initLocation();
    setupSocketChat();
    route();
}

document.addEventListener('DOMContentLoaded', () => {
    loadSettings();
    applyTheme();
    setHijriDate();
    loadDailyHadith();
    initTasbih();
    window.addEventListener('hashchange', route);
    startApp();
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
        navigator.serviceWorker.register('sw.js').catch(() => {});
    }
});
