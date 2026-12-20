// Unofficial provider: drives WhatsApp Web through whatsapp-web.js (Puppeteer/Chrome).
// Can message individuals AND groups. Use a spare number: WhatsApp may ban automated numbers.
const path = require('path');
const QRCode = require('qrcode');
const db = require('../db');

let client = null;
let state = { status: 'stopped', qr: null, me: null, error: null };

async function start() {
    if (client) return;
    let wweb;
    try { wweb = require('whatsapp-web.js'); }
    catch (e) { state = { ...state, status: 'error', error: 'whatsapp-web.js is not installed.' }; return; }

    const { Client, LocalAuth } = wweb;
    state.status = 'starting';
    client = new Client({
        authStrategy: new LocalAuth({ dataPath: path.join(db.folder, '.wwebjs_auth') }),
        puppeteer: {
            headless: true,
            args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
            ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
        },
    });

    client.on('qr', async (qr) => {
        state.status = 'qr';
        state.qr = await QRCode.toDataURL(qr).catch(() => null);
        try { require('qrcode-terminal').generate(qr, { small: true }); } catch {}
        console.log('[whatsapp] Scan the QR code (terminal or Admin panel) with the bot phone.');
    });
    client.on('ready', () => {
        state = { status: 'ready', qr: null, me: client.info?.wid?.user || null, error: null };
        console.log('[whatsapp] Connected as', state.me);
    });
    client.on('auth_failure', (m) => { state.status = 'error'; state.error = 'Auth failure: ' + m; });
    client.on('disconnected', (r) => {
        state = { status: 'stopped', qr: null, me: null, error: 'Disconnected: ' + r };
        client = null;
    });

    client.initialize().catch((e) => {
        state = { status: 'error', qr: null, me: null, error: e.message };
        client = null;
    });
}

const ready = () => state.status === 'ready';

// to: "919876543210" (digits) or a chat id like "1203...@g.us"
async function sendText(to, text) {
    if (!ready()) throw new Error('WhatsApp (web.js) is not connected.');
    const chatId = to.includes('@') ? to : `${to.replace(/\D/g, '')}@c.us`;
    await client.sendMessage(chatId, text);
}

async function listGroups() {
    if (!ready()) return [];
    const chats = await client.getChats();
    return chats.filter(c => c.isGroup).map(c => ({ id: c.id._serialized, name: c.name }));
}

module.exports = {
    name: 'webjs',
    supportsGroups: true,
    start, sendText, listGroups,
    status: () => ({ provider: 'webjs', ...state }),
};
