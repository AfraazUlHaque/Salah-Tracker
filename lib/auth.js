const crypto = require('crypto');
const db = require('./db');

const SESSION_DAYS = 60;
const ADMINS = (process.env.ADMIN_USERNAMES || '')
    .split(',').map(s => s.trim().toLowerCase()).filter(Boolean);

const isAdmin = (username) => ADMINS.includes(String(username || '').toLowerCase());

async function createSession(username) {
    const token = crypto.randomBytes(32).toString('hex');
    await db.sessions.insert({ token, username, createdAt: new Date() });
    return token;
}

async function userFromToken(token) {
    if (!token || typeof token !== 'string') return null;
    const s = await db.sessions.findOne({ token });
    if (!s) return null;
    if (Date.now() - new Date(s.createdAt).getTime() > SESSION_DAYS * 864e5) {
        await db.sessions.remove({ token });
        return null;
    }
    return s.username;
}

function tokenFromReq(req) {
    const h = req.headers.authorization || '';
    return h.startsWith('Bearer ') ? h.slice(7) : null;
}

// Express middleware: rejects requests without a valid session.
async function requireAuth(req, res, next) {
    try {
        const username = await userFromToken(tokenFromReq(req));
        if (!username) return res.status(401).json({ error: 'Please sign in again.' });
        req.username = username;
        req.isAdmin = isAdmin(username);
        next();
    } catch (e) {
        res.status(500).json({ error: 'Session check failed.' });
    }
}

function requireAdmin(req, res, next) {
    requireAuth(req, res, () => {
        if (!req.isAdmin) return res.status(403).json({ error: 'Admin only.' });
        next();
    });
}

module.exports = { createSession, userFromToken, tokenFromReq, requireAuth, requireAdmin, isAdmin };
