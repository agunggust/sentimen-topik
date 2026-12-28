// Ambil data langsung waktu pengunjung mencari. Tidak ada data contoh di sini.
//   Berita   : GDELT, langsung dari browser (publik, tanpa kunci, CORS dibuka oleh GDELT)
//   Komentar : YouTube Data API lewat /api/youtube, karena kuncinya harus disimpan di server
const GDELT = "https://api.gdeltproject.org/api/v2";
const JEDA = 5500; // GDELT membatasi kira-kira satu permintaan per 5 detik
let terakhir = 0;

export class GagalSumber extends Error {
  // detail: catatan teknis tiap percobaan, supaya penyebabnya bisa dilacak dari layar.
  constructor(pesan, saran = "", detail = null) { super(pesan); this.saran = saran; this.detail = detail; }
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

// GDELT membatasi permintaan dengan kode 429, dan jawaban itu tidak membawa izin CORS. Akibatnya
// browser cuma bilang "gagal", persis seperti koneksi putus. Jadi dua-duanya dicoba ulang dengan jeda.
export const JEDA_ULANG = [12000, 25000];
let diblokirHalaman = false; // true kalau tempat halaman ini dibuka (misalnya pratinjau aplikasi) melarang akses internet
globalThis.document?.addEventListener("securitypolicyviolation", (e) => { if (/connect-src|default-src/.test(e.effectiveDirective)) diblokirHalaman = true; });
const simpanan = new Map(); // jawaban yang sama dipakai lagi selama 15 menit, sesuai Cache-Control GDELT

async function panggilGdelt(nama, alamat, kabari, detail) {
  const lama = simpanan.get(alamat);
  if (lama && Date.now() - lama.waktu < 9e5) return lama.hasil;
  for (let coba = 0; ; coba++) {
    const sisa = terakhir + JEDA - Date.now();
    if (sisa > 0) { kabari("Menunggu giliran, GDELT minta jeda 5 detik antar permintaan"); await tidur(sisa); }
    kabari(`Mengambil berita dari GDELT (${nama})`);
    terakhir = Date.now();
    let catatan;
    try {
      const r = await ambil(alamat), teks = await r.text();
      catatan = `kode ${r.status}, ${teks.length} huruf`;
      if (r.ok && !/limit requests/i.test(teks.slice(0, 300))) {
        detail.push({ nama, alamat, catatan });
        const hasil = olahGdelt(teks);
        simpanan.set(alamat, { waktu: Date.now(), hasil });
        return hasil;
      }
      if (r.status !== 429 && r.status < 500 && !r.ok) { detail.push({ nama, alamat, catatan }); throw new GagalSumber(`GDELT menjawab dengan kode ${r.status}.`, "Coba kata lain.", detail); }
    } catch (e) {
      if (e instanceof GagalSumber) { e.detail = detail; throw e; }
      catatan = e.name === "AbortError" ? "tidak dijawab dalam 30 detik" : `diblokir browser atau tidak tersambung (${e.message})`;
    }
    terakhir = Date.now();
    detail.push({ nama, alamat, catatan });
    await tidur(50);
    if (diblokirHalaman) throw new GagalSumber("Halaman ini dibuka di pratinjau yang memblokir internet.", "Unduh berkasnya, lalu buka langsung di Chrome atau Edge.", detail);
    if (globalThis.navigator?.onLine === false) throw new GagalSumber("Perangkat ini lagi tidak tersambung ke internet.", "Cek koneksinya, lalu coba lagi.", detail);
    if (coba >= JEDA_ULANG.length) {
      throw new GagalSumber("GDELT belum mau menjawab setelah 3 kali dicoba.",
        "Biasanya karena GDELT lagi membatasi permintaan. Tunggu beberapa menit, lalu coba lagi. Kalau tautan di bawah bisa dibuka tapi pencarian tetap gagal, berarti halaman ini yang diblokir.", detail);
    }
    const jeda = JEDA_ULANG[coba];
    kabari(`GDELT belum menjawab, dicoba lagi dalam ${Math.round(jeda / 1000)} detik (percobaan ${coba + 2} dari ${JEDA_ULANG.length + 1})`);
    await tidur(jeda);
  }
}

export function alamatGdelt(topik, rentang) {
  const p = new URLSearchParams({ mode: "artlist", format: "json", sort: "datedesc" }), q = susunKueri(topik);
  if (rentang === "3bulan") {
    // DOC API mencari di terjemahan Inggris, makanya paling cocok untuk nama orang, lembaga, atau istilah.
    p.set("query", `${q} sourcelang:indonesian`); p.set("maxrecords", "250"); p.set("timespan", "3months");
    return `${GDELT}/doc/doc?${p}`;
  }
  // Context API mencari kata aslinya di isi berita berbahasa Indonesia, maksimal 72 jam ke belakang.
  p.set("query", q); p.set("maxrecords", "200"); p.set("timespan", "72h"); p.set("searchlang", "indonesian");
  return `${GDELT}/context/context?${p}`;
}

// Balikin juga rentang yang akhirnya dipakai: kalau 3 hari terlalu sepi, otomatis pindah ke 3 bulan.
export async function ambilBerita(topik, rentang, kabari = () => {}, minimal = 20) {
  if (susunKueri(topik).replace(/[^\p{L}\p{N}]/gu, "").length < 3) throw new GagalSumber("Topiknya terlalu pendek.", "Pakai minimal 3 huruf.");
  const detail = [], NAMA = { "3hari": "3 hari terakhir", "3bulan": "3 bulan terakhir" };
  const ambilRentang = (r) => panggilGdelt(NAMA[r], alamatGdelt(topik, r), kabari, detail);
  if (rentang === "3bulan") return { ...(await ambilRentang("3bulan")), rentang, detail };
  let pendek = null, galat = null;
  try { pendek = await ambilRentang("3hari"); } catch (e) { galat = e; }
  if (pendek && pendek.butir.length >= minimal) return { ...pendek, rentang, detail };
  // Kalau GDELT-nya memang lagi tidak menjawab, jangan ditambah permintaan lagi.
  if (galat && /belum mau menjawab/.test(galat.message)) throw galat;
  try {
    const panjang = await ambilRentang("3bulan");
    if (!pendek || panjang.butir.length > pendek.butir.length) return { ...panjang, rentang: "3bulan", dialihkan: true, detail };
  } catch (e) { if (!pendek?.butir.length) throw galat ?? e; }
  return { ...(pendek ?? { butir: [], kembar: 0 }), rentang, detail };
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
