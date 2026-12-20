# 🕌 Salah Tracker v2

A full-stack, mobile-friendly Islamic companion: track your five daily prayers, read the Quran in IndoPak script, learn from the lives of the Sahaba, browse an Islamic library and get prayer reminders on WhatsApp.

---

## ✨ Features

### Prayer tracking
- **Accurate prayer times** from your GPS or a city you search for, with **12 calculation methods** and Hanafi/Shafi'i Asr
- Live **countdown** to the next prayer and the current prayer window
- Mark each prayer as **🕌 Jamaat, ✅ On time, ⏰ Late or ✖ Missed**, and log **past days**
- **Sunnah & habits:** Tahajjud, Ishraq, Duha, morning/evening Adhkar, fasting, sadaqah, Quran pages read and a daily note
- **Qaza tracker:** count prayers you owe and tick them off as you make them up (missed prayers are added automatically)
- **Browser notifications** at, or before, each prayer, with an optional chime

### Insights
- Stats: total prayers, days logged, consistency, **current and best streak**, Jamaat rate
- **26-week prayer calendar** (heatmap), a 7-day chart, per-prayer completion and a "how you prayed" breakdown
- **14 achievement badges**, a history table and **CSV/JSON export**

### Quran (Indian / IndoPak style)
- All 114 surahs and **30 Paras** with their traditional names
- **IndoPak Nastaleeq** Arabic text with translations in **Urdu** (Fateh Muhammad Jalandhari), **Hindi** (Azizul Haque al-Umari) and **English** (Saheeh International); switch each on or off
- **Audio** (Mishary Alafasy): play one ayah or the whole surah with highlighting
- Bookmarks, "continue reading" and adjustable font size

### Library & learning
- **Books:** a curated list of free classics (Tafsir, Hadith, Seerah, Fiqh), plus **PDFs you upload** that users read inside the app
- **Stories of the Sahaba:** 17 companions, each with the story, lessons and **sources** (Bukhari, Muslim, Tirmidhi, Sirah Ibn Hisham and others)
- **Hadith of the Day**, more narrations on demand, and sharing to WhatsApp

### Tools
- **Qibla compass** (uses the phone's compass where available)
- **Tasbih counter** with presets, targets and vibration
- **Monthly timetable**, printable

### Community
- Live **reflection chat** (24-hour window) with an online count

### Notifications on WhatsApp
- Users verify their number with a code, then choose which prayers to be reminded of, how many minutes early, and an optional daily hadith
- Admins can send **reminders and the daily hadith to WhatsApp groups**

### App
- **Install on your phone** (PWA) and open it offline
- **Light/dark theme**
- Guest mode keeps data on the device; creating an account **moves guest data** into it

---

## 🛠️ Tech stack
Node.js, Express 5, Socket.io, NeDB, Adhan-JS, bcrypt.js, Multer · Vanilla HTML/CSS/JS frontend · Quran.com API · OpenStreetMap Nominatim · whatsapp-web.js / WhatsApp Cloud API

---

## 💻 Run locally

```bash
git clone https://github.com/AfraazUlHaque/Salah-Tracker.git
cd Salah-Tracker
npm install
npm start          # http://localhost:3040
```

### Environment variables

| Variable | Purpose |
|---|---|
| `PORT` | Server port (default `3040`) |
| `DATA_DIR` | Folder for the database and uploaded books (production default: `/opt/render/project/src/data`) |
| `ADMIN_USERNAMES` | Comma-separated usernames that can open **Admin** (upload books, manage WhatsApp), e.g. `afraaz` |
| `BOOK_MAX_MB` | Max PDF upload size (default 50) |
| `WHATSAPP_PROVIDER` | `none` (default), `webjs` or `cloud` |

---

## 📲 WhatsApp setup

Choose one provider with `WHATSAPP_PROVIDER`.

### Option A — `webjs` (free, supports groups)
Uses **whatsapp-web.js**, which runs WhatsApp Web in a headless Chrome.
1. Set `WHATSAPP_PROVIDER=webjs` and start the server.
2. Sign in as an admin, open **Admin → WhatsApp** and scan the QR code with the bot phone (WhatsApp → Linked devices). The QR also prints in the server log.
3. Add the bot number to your groups. They appear under **Admin → Groups**; switch on reminders and the daily hadith for each.

⚠️ This is **not an official WhatsApp API**. WhatsApp may ban numbers that send automated messages, so use a spare number. Messages are spaced 2.5 seconds apart to reduce that risk. The server must stay running with Chrome available: Render's free tier sleeps and lacks Chrome, so use a paid instance, Docker, or a VPS (set `CHROME_PATH` if Chrome is not found).

### Option B — `cloud` (official Meta WhatsApp Cloud API)
1. Create a Meta Business app with WhatsApp and get a **permanent token** and **phone number ID**.
2. In WhatsApp Manager, create a **message template** with one body variable, e.g. `Assalamu alaikum! {{1}}`, and wait for approval.
3. Set:
   - `WHATSAPP_PROVIDER=cloud`
   - `WA_CLOUD_TOKEN`, `WA_CLOUD_PHONE_NUMBER_ID`, `WA_CLOUD_TEMPLATE` (template name)
   - optional: `WA_CLOUD_TEMPLATE_LANG` (default `en`), `WA_GRAPH_VERSION` (default `v21.0`)

The Cloud API **cannot post into ordinary groups**, and Meta charges per template message.

---

## 🔒 Security changes in v2
- Sign-in now issues a **session token**. In v1 anyone could read or change another user's records by sending their username. **v1 users simply sign in again once**; their old data is kept.
- Chat messages are shown as plain text, so they cannot inject HTML or scripts, and the server checks who is sending.
- Usernames: 3–24 letters, numbers, `_` or `.`; passwords: at least 6 characters (for new accounts).

## 📚 Content notes
- Quran text, translations and audio are loaded live from the Quran.com API.
- The Sahaba stories are short retellings with sources listed. Please have a scholar review any changes to `data/sahaba.js`.
- Only upload books you have the right to share.

---

© Developed by AfraazUL Haque
