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
  if (start === -1) {
    throw new Error('Respons tidak mengandung objek JSON yang valid.');
  }
  let depth = 0;
  let inString = false;
  let escape = false;
  for (let i = start; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (escape) {
      escape = false;
      continue;
    }
    if (ch === '\\' && inString) {
      escape = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (!inString) {
      if (ch === '{') depth++;
      else if (ch === '}') {
        depth--;
        if (depth === 0) {
          return cleaned.slice(start, i + 1);
        }
      }
    }
  }
  throw new Error('Objek JSON tidak lengkap (kurung kurawal penutup tidak ditemukan).');
}

async function generateDailyJson() {
  if (!GEMINI_API_KEY) throw new Error('GEMINI_API_KEY belum diset.');

  // Baca ayat dari doa-harian.json hari sebelumnya agar tidak terulang
  let previousVerses = [];
  try {
    const prevRaw = await fs.readFile('doa-harian.json', 'utf8');
    const prevData = JSON.parse(prevRaw);
    if (prevData && prevData.verses && typeof prevData.verses === 'object') {
      previousVerses = Object.values(prevData.verses).flat().filter(Boolean);
    }
  } catch {
    // Abaikan jika file belum ada atau belum valid
  }

  const avoidClause = previousVerses.length > 0
    ? `\nJANGAN GUNAKAN ULANG ayat-ayat yang sudah dipakai kemarin berikut ini: ${previousVerses.join(', ')}.`
    : '';

  const [baliNews, nationalNews] = await Promise.all([
    fetchRssTitles('Denpasar Bali hari ini', 4),
    fetchRssTitles('Indonesia berita utama hari ini', 4)
  ]);

  const prompt = `Tanggal hari ini: ${today} (${CITY}).
Berita Bali terkini: ${baliNews.join(' | ') || 'Aktivitas masyarakat dan cuaca Denpasar'}
Berita Nasional terkini: ${nationalNews.join(' | ') || 'Dinamika bangsa dan pemerintahan Indonesia'}

Susun JSON valid (tanpa markdown \`\`\`) untuk aplikasi Ruang Doa Kairos (${CHURCH}).
PENTING: Pilih ayat-ayat Alkitab yang BERVARIASI dan SEGAR setiap hari (gunakan kekayaan Mazmur, Yesaya, Injil, Surat Paulus, Amsal, Yeremia, dll.) yang relevan dengan tema dan berita hari ini. Sertakan ringkasan/kutipan singkat isi setiap ayat tersebut di dalam objek "verseSummaries".${avoidClause}

Gunakan struktur JSON berikut:
{
  "date": "${today}",
  "updatedAt": "04.45 WITA",
  "dayTheme": "tema doa pagi singkat yang hangat & mendalam",
  "verses": {
    "tiang1": ["Referensi ayat pujian/kemuliaan Tuhan 1", "Referensi ayat pujian 2"],
    "tiang2": ["Referensi ayat syafaat kota/bangsa 1", "Referensi ayat syafaat 2"],
    "tiang3": ["Referensi ayat ketaatan/panggilan 1", "Referensi ayat ketaatan 2"],
    "rapuh1": ["Referensi ayat kecukupan/pemeliharaan 1", "Referensi ayat kecukupan 2"],
    "rapuh2": ["Referensi ayat pengampunan/relasi 1", "Referensi ayat pengampunan 2"],
    "rapuh3": ["Referensi ayat penjagaan/pengharapan 1", "Referensi ayat pengharapan 2"]
  },
  "verseSummaries": {
    "Referensi ayat 1": "Kutipan atau ringkasan singkat isi ayat 1 dalam bahasa Indonesia (TB).",
    "Referensi ayat 2": "Kutipan atau ringkasan singkat isi ayat 2 dalam bahasa Indonesia (TB)."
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
