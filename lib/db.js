const path = require('path');
const fs = require('fs');
const Datastore = require('nedb-promises');

// Render persistent disk in production, project folder locally (same as v1, so existing data is reused).
const dbFolder = process.env.DATA_DIR
    || (process.env.NODE_ENV === 'production' ? '/opt/render/project/src/data' : path.join(__dirname, '..'));

const booksFolder = path.join(dbFolder, 'uploads', 'books');
fs.mkdirSync(booksFolder, { recursive: true });

const open = (name) => Datastore.create({ filename: path.join(dbFolder, name), autoload: true });

const db = {
    folder: dbFolder,
    booksFolder,
    users: open('users.db'),        // v1 file, v2 adds qaza / whatsapp fields
    history: open('history.db'),    // v1 file: prayer records + chat messages
    sessions: open('sessions.db'),
    books: open('books.db'),
    waGroups: open('wa_groups.db'),
};

db.sessions.ensureIndex({ fieldName: 'token', unique: true }).catch(() => {});
db.history.ensureIndex({ fieldName: 'username' }).catch(() => {});

module.exports = db;
