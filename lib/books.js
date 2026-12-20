// Books: curated library (data/books.js) + admin-uploaded PDFs stored on disk.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const db = require('./db');
const curated = require('../data/books');

const MAX_MB = parseInt(process.env.BOOK_MAX_MB, 10) || 50;

const upload = multer({
    storage: multer.diskStorage({
        destination: db.booksFolder,
        filename: (req, file, cb) => cb(null, crypto.randomBytes(12).toString('hex') + '.pdf'),
    }),
    limits: { fileSize: MAX_MB * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        const ok = file.mimetype === 'application/pdf' && /\.pdf$/i.test(file.originalname);
        cb(ok ? null : new Error('Only PDF files are allowed.'), ok);
    },
});

function routes(app, { requireAdmin }) {
    app.get('/api/books', async (req, res) => {
        const uploads = await db.books.find({}).sort({ createdAt: -1 });
        res.json({
            curated,
            uploads: uploads.map(b => ({
                id: b._id, title: b.title, author: b.author, category: b.category,
                description: b.description, lang: b.lang, sizeKb: b.sizeKb, createdAt: b.createdAt,
            })),
        });
    });

    app.get('/api/books/:id/file', async (req, res) => {
        const b = await db.books.findOne({ _id: req.params.id });
        if (!b) return res.status(404).json({ error: 'Book not found.' });
        const file = path.join(db.booksFolder, path.basename(b.file));
        if (!fs.existsSync(file)) return res.status(404).json({ error: 'File missing.' });
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `inline; filename="${b.title.replace(/[^\w\- ]/g, '')}.pdf"`);
        fs.createReadStream(file).pipe(res);
    });

    app.post('/api/admin/books', requireAdmin, (req, res) => {
        upload.single('file')(req, res, async (err) => {
            if (err) return res.status(400).json({ error: err.message });
            if (!req.file) return res.status(400).json({ error: 'Choose a PDF file.' });
            const t = (v, n) => String(v || '').trim().slice(0, n);
            if (!t(req.body.title, 150)) {
                fs.unlink(req.file.path, () => {});
                return res.status(400).json({ error: 'Title is required.' });
            }
            const doc = await db.books.insert({
                title: t(req.body.title, 150), author: t(req.body.author, 100),
                category: t(req.body.category, 50) || 'Uploaded', lang: t(req.body.lang, 50),
                description: t(req.body.description, 500), file: req.file.filename,
                sizeKb: Math.round(req.file.size / 1024), uploadedBy: req.username, createdAt: new Date(),
            });
            res.json({ success: true, id: doc._id });
        });
    });

    app.delete('/api/admin/books/:id', requireAdmin, async (req, res) => {
        const b = await db.books.findOne({ _id: req.params.id });
        if (!b) return res.status(404).json({ error: 'Book not found.' });
        fs.unlink(path.join(db.booksFolder, path.basename(b.file)), () => {});
        await db.books.remove({ _id: b._id });
        res.json({ success: true });
    });
}

module.exports = { routes };
