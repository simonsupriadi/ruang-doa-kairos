```javascript
/**
 * Skrip otomatis pembaruan doa harian & isu aktual (Denpasar/Bali & Nasional).
 * Dijalankan setiap pukul 04.45 WITA (20:45 UTC) via GitHub Actions.
 */
import fs from 'node:fs/promises';

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const CHURCH = 'Kairos Church';
const CITY = 'Denpasar, Bali';

// Ambil tanggal hari ini dalam zona waktu WITA (Asia/Makassar)
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Makassar' });

async function fetchRssTitles(query, limit = 5) {
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=id&gl=ID&ceid=ID:id`;
  const res = await fetch(url);
  const xml = await res.text();
  const matches = [...xml.matchAll(/<title><!\[CDATA\[(.*?)\]\]><\/title>|<title>(.*?)<\/title>/g)];
  return matches
    .map(m => (m[1] || m[2] || '').trim())
    .filter(t => t && !t.includes('Google News'))
    .slice(0, limit);
}

function extractCleanJson(text) {
  const cleaned = text.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) {
    throw new Error('Respons tidak mengandung objek JSON yang valid.');
  }
  return cleaned.slice(start, end + 1);
}

async function generateDailyJson() {
  if (!GEMINI_API_KEY) throw new Error('GEMINI_API_KEY belum diset.');

  const [baliNews, nationalNews] = await Promise.all([
    fetchRssTitles('Denpasar Bali hari ini', 4),
    fetchRssTitles('Indonesia berita utama hari ini', 4)
  ]);

  const combinedTitles = [...baliNews, ...nationalNews].slice(0, 6);

  const prompt = `
Hari ini tanggal ${today} di ${CITY}.
Berikut beberapa judul berita aktual hari ini:
${combinedTitles.map((t, i) => `${i + 1}. ${t}`).join('\n')}

Susun JSON valid (tanpa markdown \`\`\`) untuk aplikasi Ruang Doa Kairos (${CHURCH}) dengan struktur:
{
  "date": "${today}",
  "updatedAt": "04.45 WITA",
  "dayTheme": "tema doa pagi singkat yang hangat & mendalam",
  "verses": {
    "tiang1": ["Mazmur 24:1", "Mazmur 19:2"],
    "tiang2": ["1 Timotius 2:1–2", "Filipi 4:6–7"],
    "tiang3": ["Kolose 3:23–24", "Kejadian 2:15"],
    "rapuh1": ["Ratapan 3:22–23", "Mazmur 24:1"],
    "rapuh2": ["Efesus 4:32", "Filipi 4:6–7"],
    "rapuh3": ["1 Korintus 10:13", "Roma 12:12"]
  },
  "tiang1Prompt": "doa singkat menyatu dengan ayat tiang1",
  "tiang2Prompt": "doa syafaat kota & pemimpin menyatu dengan ayat tiang2",
  "tiang3Prompt": "doa ketaatan & panggilan menyatu dengan ayat tiang3",
  "rapuh1Prompt": "doa kecukupan hari ini menyatu dengan ayat rapuh1",
  "rapuh2Prompt": "doa pengampunan menyatu dengan ayat rapuh2",
  "rapuh3Prompt": "doa penjagaan & pengharapan menyatu dengan ayat rapuh3",
  "examen": {
    "tiang1": "pertanyaan refleksi singkat",
    "tiang2": "pertanyaan refleksi singkat",
    "tiang3": "pertanyaan refleksi singkat",
    "rapuh1": "pertanyaan refleksi singkat",
    "rapuh2": "pertanyaan refleksi singkat",
    "rapuh3": "pertanyaan refleksi singkat"
  },
  "newsItems": [
    { "id": "n1", "category": "Lokal Bali", "headline": "ringkasan isu 1", "prayerPoint": "pokok doa 1" },
    { "id": "n2", "category": "Nasional", "headline": "ringkasan isu 2", "prayerPoint": "pokok doa 2" },
    { "id": "n3", "category": "Masyarakat", "headline": "ringkasan isu 3", "prayerPoint": "pokok doa 3" }
  ]
}`;

  const models = ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-3.0-flash'];
  let payload = null;
  let lastError = '';

  for (const model of models) {
    const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${GEMINI_API_KEY}`;
    const res = await fetch(apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json' }
      })
    });

    if (res.ok) {
      payload = await res.json();
      console.log(`Berhasil memakai model: ${model}`);
      break;
    }
    const errText = await res.text();
    lastError = `${model} -> HTTP ${res.status}: ${errText}`;
    console.warn(`Gagal (${lastError})`);
  }

  if (!payload) throw new Error('Semua model Gemini gagal. Terakhir: ' + lastError);
  const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
  const parsed = JSON.parse(extractCleanJson(rawText));

  await fs.writeFile('doa-harian.json', JSON.stringify(parsed, null, 2), 'utf8');
  console.log(`Berhasil memperbarui doa-harian.json untuk ${today}`);
}

generateDailyJson().catch(err => {
  console.error(err);
  process.exit(1);
});
```
