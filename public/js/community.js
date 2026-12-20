// ═══ COMMUNITY: hadith + live chat ═══
let socket;
let currentHadith = null;

async function loadHadith() {
    try {
        currentHadith = await api('/api/hadith');
        $('hadithArabic').textContent = currentHadith.arabic;
        $('hadithText').textContent = `"${currentHadith.text}"`;
        $('hadithSource').textContent = `— ${currentHadith.source}`;
    } catch {}
}
function shareHadith() {
    if (!currentHadith) return;
    const text = `${currentHadith.arabic}\n\n"${currentHadith.text}"\n— ${currentHadith.source}`;
    if (navigator.share) navigator.share({ text }).catch(() => {});
    else window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
}

// Messages are rendered with textContent only, so nobody can inject HTML/scripts (v1 used innerHTML).
function addChatMessage(msg) {
    const box = $('chatMessages');
    const mine = msg.alias === App.user;
    const wrap = document.createElement('div');
    wrap.className = `msg ${mine ? 'mine' : 'other'}`;
    const bubble = document.createElement('div');
    bubble.className = 'msg-bubble';
    bubble.textContent = msg.text;
    const meta = document.createElement('div');
    meta.className = 'msg-meta';
    const when = msg.timestampRaw ? new Date(msg.timestampRaw).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : msg.timestamp;
    meta.textContent = `${mine ? 'You' : msg.alias} · ${when}`;
    wrap.append(bubble, meta);
    box.appendChild(wrap);
    box.scrollTop = box.scrollHeight;
}

async function setupSocketChat() {
    if (typeof io === 'undefined' || !App.user) return;
    if (socket) socket.disconnect();
    $('chatMessages').innerHTML = '';
    $('myAlias').textContent = App.user;
    try { (await api('/api/chat/history')).forEach(addChatMessage); } catch {}

    const auth = App.token ? { token: App.token } : { guest: App.user };
    socket = BACKEND_URL ? io(BACKEND_URL, { auth }) : io({ auth });
    socket.on('incomingMessage', addChatMessage);
    socket.on('onlineCount', n => ($('onlineCount').textContent = n));
}

function sendChat() {
    const input = $('chatInput');
    const text = input.value.trim();
    if (!text || !socket) return;
    socket.emit('sendMessage', { text });
    input.value = '';
}
