# Salah Tracker

**A mobile-friendly web app for logging the five daily prayers and keeping up consistency.**

## Features

- Prayer times calculated for your location with Adhan-JS
- Daily check-off with history and streak analytics
- Accounts with passwords hashed using bcrypt
- Shared chat in real time over Socket.io
- Hijri date and a hadith panel

**Stack:** Node.js, Express, Socket.io, NeDB, HTML, CSS, JavaScript. Location names come from OpenStreetMap.

## Running it

```bash
npm install
npm start
```

Then open http://localhost:3040. Data is stored in local NeDB files.
