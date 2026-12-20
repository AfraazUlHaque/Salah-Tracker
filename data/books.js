// Curated library: well-known books that are free to read online from their publishers' or
// public archives. Hadith collections link to sunnah.com; other titles open an archive.org search
// so readers pick an edition there.
const archive = (q) => `https://archive.org/search?query=${encodeURIComponent(q)}`;

module.exports = [
    // Quran & Tafsir
    { title: 'Tafsir Ibn Kathir', author: 'Ismail ibn Kathir', category: 'Quran & Tafsir', lang: 'English / Urdu',
      description: 'Classical verse-by-verse explanation of the Quran using Quran, hadith and the sayings of the Salaf.',
      url: archive('Tafsir Ibn Kathir') },
    { title: "Ma'ariful Quran", author: 'Mufti Muhammad Shafi', category: 'Quran & Tafsir', lang: 'Urdu / English',
      description: 'Widely read tafsir from the Indian subcontinent, with fiqh notes for each passage.',
      url: archive("Maariful Quran Mufti Shafi") },
    { title: 'Tafheem-ul-Quran', author: 'Abul Ala Maududi', category: 'Quran & Tafsir', lang: 'Urdu / English',
      description: 'Tafsir written for the modern reader, with background to each surah.',
      url: archive('Tafheem ul Quran') },

    // Hadith
    { title: 'Sahih al-Bukhari', author: 'Imam al-Bukhari', category: 'Hadith', lang: 'Arabic / English',
      description: 'The most authentic collection of hadith after the Quran.', url: 'https://sunnah.com/bukhari' },
    { title: 'Sahih Muslim', author: 'Imam Muslim', category: 'Hadith', lang: 'Arabic / English',
      description: 'The second of the two Sahih collections.', url: 'https://sunnah.com/muslim' },
    { title: 'Riyad as-Salihin', author: 'Imam an-Nawawi', category: 'Hadith', lang: 'Arabic / English',
      description: 'Gardens of the Righteous — hadith arranged by topic for daily character and worship.',
      url: 'https://sunnah.com/riyadussalihin' },
    { title: "40 Hadith an-Nawawi", author: 'Imam an-Nawawi', category: 'Hadith', lang: 'Arabic / English',
      description: 'Forty-two foundational hadith every Muslim should know.', url: 'https://sunnah.com/nawawi40' },
    { title: 'Al-Adab al-Mufrad', author: 'Imam al-Bukhari', category: 'Hadith', lang: 'Arabic / English',
      description: 'Hadith on manners, family, neighbours and character.', url: 'https://sunnah.com/adab' },
    { title: 'Shamail at-Tirmidhi', author: 'Imam at-Tirmidhi', category: 'Hadith', lang: 'Arabic / English',
      description: 'The appearance, habits and character of the Prophet ﷺ.', url: 'https://sunnah.com/shamail' },
    { title: 'Bulugh al-Maram', author: 'Ibn Hajar al-Asqalani', category: 'Hadith', lang: 'Arabic / English',
      description: 'Hadith that form the evidence for fiqh rulings.', url: 'https://sunnah.com/bulugh' },

    // Dua & Adhkar
    { title: 'Hisn al-Muslim (Fortress of the Muslim)', author: "Sa'id ibn Wahf al-Qahtani", category: 'Dua & Adhkar', lang: 'Arabic / English',
      description: 'Pocket collection of authentic duas for every part of the day.', url: 'https://sunnah.com/hisn' },

    // Seerah & History
    { title: 'Ar-Raheeq al-Makhtum (The Sealed Nectar)', author: 'Safiur Rahman Mubarakpuri', category: 'Seerah & History', lang: 'English / Urdu / Hindi',
      description: 'Award-winning biography of the Prophet ﷺ, written by a scholar from India.',
      url: archive('Ar-Raheeq Al-Makhtum Sealed Nectar') },
    { title: 'Seerat-un-Nabi', author: 'Shibli Nomani & Sulaiman Nadvi', category: 'Seerah & History', lang: 'Urdu / English',
      description: 'Multi-volume classic of Indian scholarship on the life of the Prophet ﷺ.',
      url: archive('Seerat un Nabi Shibli Nomani') },
    { title: 'Hayatus Sahabah', author: 'Muhammad Yusuf Kandhlawi', category: 'Seerah & History', lang: 'Urdu / English',
      description: 'Lives of the Companions, collected from classical sources.',
      url: archive('Hayatus Sahabah') },
    { title: 'Stories of the Prophets', author: 'Ismail ibn Kathir', category: 'Seerah & History', lang: 'English / Urdu',
      description: "Qasas al-Anbiya — the prophets from Adam to Isa (peace be upon them).",
      url: archive('Stories of the Prophets Ibn Kathir') },

    // Fiqh & Spirituality
    { title: 'Bahishti Zewar', author: 'Ashraf Ali Thanwi', category: 'Fiqh & Daily Life', lang: 'Urdu / English / Hindi',
      description: 'Classic Hanafi guide to worship, family life and manners, widely read in India.',
      url: archive('Bahishti Zewar') },
    { title: 'Fiqh as-Sunnah', author: 'Sayyid Sabiq', category: 'Fiqh & Daily Life', lang: 'English / Urdu',
      description: 'Rulings of worship explained with their evidences.', url: archive('Fiqh us Sunnah Sayyid Sabiq') },
    { title: 'Purification of the Heart', author: 'Hamza Yusuf (from Imam al-Mawlud)', category: 'Spirituality', lang: 'English',
      description: 'Diseases of the heart and their cures.', url: archive('Purification of the Heart Hamza Yusuf') },
    { title: 'Ihya Ulum al-Din (selections)', author: 'Imam al-Ghazali', category: 'Spirituality', lang: 'English / Urdu',
      description: 'The Revival of the Religious Sciences — worship, habits and the inner life.',
      url: archive('Ihya Ulum al-Din Ghazali') },
];
