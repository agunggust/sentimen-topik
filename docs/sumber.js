// Ambil data waktu pengunjung mencari. Tidak ada data contoh di sini.
//   Berita   : arsip judul berita Indonesia dari GDELT di data/, dikumpulkan oleh tarik.py
//   Komentar : YouTube Data API lewat /api/youtube, karena kuncinya harus disimpan di server

export class GagalSumber extends Error {
  // detail: catatan teknis tiap percobaan, supaya penyebabnya bisa dilacak dari layar.
  constructor(pesan, saran = "", detail = null) { super(pesan); this.saran = saran; this.detail = detail; }
}

const rapikan = (s) => (s ?? "").replace(/\s+/g, " ").trim();
export const kunciTeks = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

function bacaWaktu(s) {
  const m = /^(\d{4})(\d\d)(\d\d)T?(\d\d)(\d\d)(\d\d)Z?$/.exec(s ?? "");
  const d = m ? new Date(Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6])) : new Date(s);
  return isNaN(d) ? null : d;
}

const tautanAman = (u) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : null; } catch { return null; } };

async function ambil(url, opsi = {}) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 30000);
  try { return await fetch(url, { ...opsi, signal: c.signal }); }
  finally { clearTimeout(t); }
}

// Istilah yang artinya sama. Kalau dipakai, aplikasi menuliskannya di hasil supaya pengunjung tahu.
const PADANAN = [
  ["bbm", "bahan bakar minyak"], ["mbg", "makan bergizi gratis"], ["ikn", "ibu kota nusantara"], ["phk", "pemutusan hubungan kerja"],
  ["umkm", "usaha mikro"], ["bansos", "bantuan sosial"], ["pilpres", "pemilihan presiden"], ["pilkada", "pemilihan kepala daerah"],
  ["judol", "judi online"], ["pinjol", "pinjaman online"], ["ojol", "ojek online"], ["nataru", "natal dan tahun baru"],
  ["krl", "commuter line"], ["miras", "minuman keras"], ["curanmor", "pencurian motor"],
];
const SPBU_SWASTA = ["swasta", "shell", "bp", "vivo"];

// Topik jadi daftar syarat. Tiap syarat berisi pilihan kata, dan satu saja yang cocok sudah cukup.
export function susunSyarat(topik) {
  const frasa = [];
  let sisa = " " + kunciTeks(topik.replace(/["“”]([^"“”]+)["“”]/g, (_, f) => { frasa.push(kunciTeks(f)); return " "; })) + " ";
  const padanan = [], syarat = frasa.filter(Boolean).map((f) => [f]);
  for (const pasangan of PADANAN) {
    const kena = pasangan.find((p) => sisa.includes(` ${p} `));
    if (!kena) continue;
    sisa = sisa.replace(` ${kena} `, " "); syarat.push([kena, ...pasangan.filter((p) => p !== kena)]);
    padanan.push(...pasangan.filter((p) => p !== kena));
  }
  for (const kata of sisa.split(" ").filter(Boolean)) syarat.push([kata]);
  const punya = (k) => syarat.find((s) => s.includes(k));
  if (punya("swasta") && (punya("bbm") || punya("spbu"))) {
    // Berita jarang menulis "BBM swasta", yang ditulis nama mereknya.
    punya("swasta").splice(0, 1, ...SPBU_SWASTA); padanan.push(...SPBU_SWASTA.slice(1));
    const jenis = punya("bbm") ?? punya("spbu");
    for (const k of ["bbm", "spbu"]) if (!punya(k)) { jenis.push(k); padanan.push(k); }
  }
  return { syarat, padanan };
}

const memuat = (isi, kata) => isi.includes(` ${kata} `);
export const cocok = (isi, syarat) => syarat.every((s) => s.some((k) => memuat(isi, k)));

let indeks = null;
const hariTersimpan = new Map();

async function ambilJson(alamat, opsi) {
  let r;
  try { r = await ambil(alamat, opsi); } catch { throw new GagalSumber("Arsip beritanya tidak bisa diunduh.", "Cek koneksi internet, lalu coba lagi."); }
  if (!r.ok) throw new GagalSumber("Arsip beritanya belum ada di sini.", "Jalankan dulu python tarik.py, caranya ada di README.");
  return r.json();
}

export async function infoArsip() { return (indeks ??= await ambilJson("data/index.json", { cache: "no-cache" })); }

async function ambilHari(tgl) {
  if (!hariTersimpan.has(tgl)) {
    const versi = encodeURIComponent(indeks.hari[tgl].sampai);
    hariTersimpan.set(tgl, (await ambilJson(`data/${tgl}.json?v=${versi}`)).map(([judul, url, jam, ringkas]) => ({
      teks: judul, tautan: tautanAman(url), kutipan: ringkas, isi: ` ${kunciTeks(judul)} | ${kunciTeks(ringkas)} `,
      waktu: new Date(`${tgl}T${jam.slice(0, 2)}:${jam.slice(2)}:00Z`), sumber: (/^https?:\/\/(?:www\.)?([^/]+)/.exec(url) ?? [])[1] ?? "",
    })));
  }
  return hariTersimpan.get(tgl);
}

async function muat(hari, kabari) {
  const tgl = Object.keys((await infoArsip()).hari).sort().reverse().slice(0, hari), isi = [];
  let selesai = 0, berikut = 0;
  const kerja = async () => {
    while (berikut < tgl.length) {
      const i = berikut++;
      isi[i] = await ambilHari(tgl[i]);
      kabari(`Membaca berita ${++selesai} dari ${tgl.length} hari`);
    }
  };
  await Promise.all([1, 2, 3, 4].map(kerja));
  return isi.flat();
}

function saring(semua, syarat) {
  const lihat = new Set(), butir = [];
  let kembar = 0;
  for (const b of semua) {
    if (!cocok(b.isi, syarat)) continue;
    const k = b.isi.slice(0, b.isi.indexOf("|"));
    if (lihat.has(k)) { kembar++; continue; }
    lihat.add(k); butir.push(b);
  }
  return { butir, kembar };
}

// Kalau berita di rentang pendek kurang dari minimal, cari lagi di seluruh arsip. Kata kuncinya tidak pernah diubah
// diam-diam: kalau tetap sepi, pengunjung ditawari kata yang memang ada beritanya.
export async function ambilBerita(topik, hari, kabari = () => {}, minimal = 20) {
  const { syarat, padanan } = susunSyarat(topik);
  if (!syarat.length || syarat.every((s) => s[0].length < 2)) throw new GagalSumber("Topiknya terlalu pendek.", "Pakai minimal 2 huruf.");
  const penuh = Object.keys((await infoArsip()).hari).length;
  let pakai = Math.min(hari, penuh), semua = await muat(pakai, kabari), h = saring(semua, syarat);
  if (h.butir.length < minimal && pakai < penuh) {
    const semuaHari = await muat(penuh, kabari), luas = saring(semuaHari, syarat);
    h = luas; semua = semuaHari; pakai = penuh;
  }
  const saran = [];
  if (h.butir.length < minimal && syarat.length > 1) {
    for (const s of syarat) {
      const n = saring(semua, [s]).butir.length;
      if (n >= minimal && !/^(yang|dan|di|ke|dari|untuk|soal|tentang|pada|oleh)$/.test(s[0])) saran.push({ kata: s[0], n });
    }
    saran.sort((a, b) => a.n - b.n);
  }
  return { ...h, hari: pakai, dialihkan: pakai > hari, padanan, saran, syarat };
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
