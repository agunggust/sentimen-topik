// Ambil data langsung waktu pengunjung mencari. Tidak ada data contoh di sini.
//   Berita   : GDELT, langsung dari browser (publik, tanpa kunci, CORS dibuka oleh GDELT)
//   Komentar : YouTube Data API lewat /api/youtube, karena kuncinya harus disimpan di server
const GDELT = "https://api.gdeltproject.org/api/v2";
const JEDA = 5500; // GDELT membatasi kira-kira satu permintaan per 5 detik
let terakhir = 0;

export class GagalSumber extends Error {
  constructor(pesan, saran = "") { super(pesan); this.saran = saran; }
}

const rapikan = (s) => (s ?? "").replace(/\s+/g, " ").trim();
export const kunciTeks = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const tidur = (ms) => new Promise((r) => setTimeout(r, ms));

export function susunKueri(topik) {
  // Buang tanda yang punya arti khusus di GDELT, tanda kutip untuk frasa tetap boleh.
  let q = rapikan(topik.replace(/[“”]/g, '"').replace(/[^\p{L}\p{N}\s"-]/gu, " "));
  if ((q.match(/"/g) ?? []).length % 2) q = q.replaceAll('"', "");
  return q.replace(/(^|\s)-+/g, "$1").trim();
}

function bacaWaktu(s) {
  const m = /^(\d{4})(\d\d)(\d\d)T?(\d\d)(\d\d)(\d\d)Z?$/.exec(s ?? "");
  const d = m ? new Date(Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6])) : new Date(s);
  return isNaN(d) ? null : d;
}

const tautanAman = (u) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : null; } catch { return null; } };

export function olahGdelt(teks) {
  let j;
  try { j = JSON.parse(teks); }
  catch {
    // GDELT kadang menyelipkan karakter kontrol atau garis miring yang bikin JSON-nya tidak sah.
    try { j = JSON.parse(teks.replace(/[\u0000-\u001f]/g, " ").replace(/\\(?!["\\/bfnrtu])/g, "\\\\")); }
    catch {
      const pesan = rapikan(teks.replace(/<[^>]+>/g, " ")).slice(0, 160);
      if (/limit requests/i.test(pesan)) throw new GagalSumber("GDELT lagi membatasi permintaan.", "Tunggu sekitar 10 detik, lalu coba lagi.");
      if (/too short|too common|too long/i.test(pesan)) throw new GagalSumber("GDELT menolak kata kuncinya karena terlalu pendek, terlalu umum, atau terlalu panjang.", "Coba tambah satu kata yang lebih spesifik.");
      throw new GagalSumber("Jawaban GDELT tidak bisa dibaca" + (pesan ? `: "${pesan}"` : "."), "Coba lagi sebentar lagi.");
    }
  }
  const lihat = new Set(), butir = [];
  let kembar = 0;
  for (const a of j.articles ?? []) {
    const judul = rapikan(a.title).replace(/ ([,.:;!?%)])/g, "$1");
    const k = kunciTeks(judul);
    if (!k) continue;
    if (lihat.has(k)) { kembar++; continue; }
    lihat.add(k);
    butir.push({ teks: judul, kutipan: rapikan(a.sentence), sumber: a.domain ?? "", waktu: bacaWaktu(a.seendate), tautan: tautanAman(a.url) });
  }
  return { butir, kembar };
}

async function ambil(url, opsi = {}) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 30000);
  try { return await fetch(url, { ...opsi, signal: c.signal }); }
  finally { clearTimeout(t); }
}

export async function ambilBerita(topik, rentang, kabari = () => {}) {
  const q = susunKueri(topik);
  if (q.replace(/[^\p{L}\p{N}]/gu, "").length < 3) throw new GagalSumber("Topiknya terlalu pendek.", "Pakai minimal 3 huruf.");
  const p = new URLSearchParams({ mode: "artlist", format: "json", sort: "datedesc" });
  let alamat;
  if (rentang === "3bulan") {
    // DOC API mencari di terjemahan Inggris, makanya paling cocok untuk nama orang, lembaga, atau istilah.
    p.set("query", `${q} sourcelang:indonesian`); p.set("maxrecords", "250"); p.set("timespan", "3months");
    alamat = `${GDELT}/doc/doc?${p}`;
  } else {
    // Context API mencari kata aslinya di isi berita berbahasa Indonesia, maksimal 72 jam ke belakang.
    p.set("query", q); p.set("maxrecords", "200"); p.set("timespan", "72h"); p.set("searchlang", "indonesian");
    alamat = `${GDELT}/context/context?${p}`;
  }
  const sisa = terakhir + JEDA - Date.now();
  if (sisa > 0) { kabari("Menunggu giliran, GDELT minta jeda 5 detik antar pencarian"); await tidur(sisa); }
  kabari("Mengambil berita dari GDELT");
  terakhir = Date.now();
  let r;
  try { r = await ambil(alamat); }
  catch { throw new GagalSumber("GDELT tidak bisa dihubungi dari browser ini.", "Bisa karena koneksi, karena halaman ini dibuka di pratinjau yang memblokir internet, atau karena GDELT lagi membatasi. Tunggu 10 detik lalu coba lagi."); }
  terakhir = Date.now();
  if (r.status === 429) throw new GagalSumber("GDELT lagi membatasi permintaan.", "Tunggu sekitar 10 detik, lalu coba lagi.");
  if (!r.ok) throw new GagalSumber(`GDELT menjawab dengan kode ${r.status}.`, "Coba lagi beberapa menit lagi.");
  return olahGdelt(await r.text());
}

export async function youtubeSiap() {
  if (location.protocol === "file:") return false;
  try { const r = await ambil("api/youtube?cek=1"); return r.ok && (await r.json()).siap === true; } catch { return false; }
}

export async function ambilKomentar(topik, kabari = () => {}) {
  kabari("Mengambil komentar dari YouTube");
  let r, j;
  try { r = await ambil("api/youtube?" + new URLSearchParams({ q: topik })); j = await r.json(); }
  catch { throw new GagalSumber("Server komentar tidak bisa dihubungi.", "Coba lagi sebentar lagi."); }
  if (!r.ok) throw new GagalSumber(j.pesan ?? "YouTube gagal menjawab.", j.saran ?? "");
  const lihat = new Set(), butir = [];
  let kembar = 0;
  for (const k of j.komentar) {
    const teks = rapikan(k.teks), kunci = kunciTeks(teks) || teks;
    if (!teks) continue;
    if (lihat.has(kunci)) { kembar++; continue; }
    lihat.add(kunci);
    butir.push({ teks, kutipan: "", sumber: k.judul, waktu: bacaWaktu(k.waktu),
      tautan: `https://www.youtube.com/watch?v=${encodeURIComponent(k.video)}&lc=${encodeURIComponent(k.id)}` });
  }
  return { butir, kembar };
}
