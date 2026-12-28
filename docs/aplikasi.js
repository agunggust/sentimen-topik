import { Model, LABEL } from "./model.js";
import { ambilBerita, ambilKomentar, infoArsip, cocok, youtubeSiap, kunciTeks, GagalSumber } from "./sumber.js";
import { ringkas, persenBulat, MIN_SAMPEL } from "./ringkas.js";

const $ = (id) => document.getElementById(id);
const form = $("form"), status = $("status"), gagal = $("gagal"), hasil = $("hasil");
const angka = new Intl.NumberFormat("id-ID"), des = new Intl.NumberFormat("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const tgl = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric" });
const NAMA = { berita: "judul berita", komentar: "komentar" };
const model = {};
const jamTgl = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
let adaYoutube = false, urutan = 0, ketArsip = "";

function el(tag, atribut = {}, ...anak) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(atribut)) if (v !== null && v !== undefined) k in e && k !== "style" ? (e[k] = v) : e.setAttribute(k, v);
  e.append(...anak.filter((a) => a !== null));
  return e;
}

async function muatModel(nama) {
  if (!model[nama]) {
    const tanam = $(`model-${nama}`);
    model[nama] = new Model(tanam ? JSON.parse(tanam.textContent) : await (await fetch(`model-${nama}.json`)).json());
  }
  return model[nama];
}

const nilai = (nama) => new FormData(form).get(nama);

function perbaruiKeterangan() {
  const berita = nilai("sumber") === "berita";
  $("f-rentang").hidden = !berita;
  let t = berita ? "Mencari di judul dan ringkasan berita berbahasa Indonesia. " + ketArsip
    : "Sampai 100 komentar teratas dari tiap video, dari 6 video paling relevan dalam setahun terakhir.";
  if (berita && !adaYoutube) t += " Komentar YouTube belum aktif di halaman ini.";
  $("ket-sumber").textContent = t;
}

function tampilStatus(t) { status.hidden = !t; status.textContent = t ? t + "..." : ""; }
function tampilGagal(judul, saran, tawaran) {
  gagal.replaceChildren(el("strong", {}, judul), ...(saran ? [el("p", {}, saran)] : []), ...tombolSaran(tawaran));
  gagal.hidden = false;
}

// Tawarkan kata yang memang ada beritanya. Pengunjung yang memilih, bukan aplikasi yang mengganti diam-diam.
function tombolSaran(tawaran) {
  if (!tawaran?.length) return [];
  return [el("p", { className: "tawaran" }, "Yang ada beritanya: ", ...tawaran.map((t) =>
    el("button", { type: "button", className: "lagi", onclick: () => { $("topik").value = t.kata; form.requestSubmit(); } }, `${t.kata} (${angka.format(t.n)})`)))];
}

function rentangWaktu(butir) {
  const w = butir.map((b) => b.waktu).filter(Boolean).sort((a, b) => a - b);
  if (!w.length) return "waktu tidak tercatat";
  const a = tgl.format(w[0]), b = tgl.format(w.at(-1));
  return a === b ? a : `${a} sampai ${b}`;
}

function daftar(butir) {
  const ul = el("ul"), BATAS = 4;
  const baris = (b) => el("li", {},
    b.tautan ? el("a", { href: b.tautan, target: "_blank", rel: "noopener nofollow" }, b.teks) : el("span", { className: "teks" }, b.teks),
    b.kutipan && kunciTeks(b.kutipan) !== kunciTeks(b.teks) ? el("p", { className: "kutipan" }, b.kutipan) : null,
    el("p", { className: "asal" }, [b.sumber, b.waktu && tgl.format(b.waktu), `keyakinan model ${Math.min(99, Math.round(b.yakin * 100))}%`].filter(Boolean).join(" · ")));
  ul.append(...butir.slice(0, BATAS).map(baris));
  if (butir.length <= BATAS) return [ul];
  const tombol = el("button", { type: "button", className: "lagi" }, `Lihat ${angka.format(butir.length - BATAS)} lainnya`);
  tombol.onclick = () => {
    const awal = ul.children.length;
    ul.append(...butir.slice(awal).map(baris)); tombol.remove();
    ul.children[awal].querySelector("a")?.focus();
  };
  return [ul, tombol];
}

function tampilHasil(k, saring) {
  const diJudul = (b) => k.syarat && cocok(` ${kunciTeks(b.teks)} `, k.syarat);
  const nCocok = k.butir.filter(diJudul).length;
  const pakai = saring ? k.butir.filter(diJudul) : k.butir;
  const r = ringkas(pakai.map((b) => b.kelas)), persen = persenBulat(r.porsi);
  const nSumber = new Set(pakai.map((b) => b.sumber)).size;
  const catatan = [];
  if (k.dialihkan) catatan.push(`berita di rentang yang dipilih terlalu sedikit, jadi diperluas ke ${k.hari} hari`);
  if (k.padanan?.length) catatan.push(`ikut mencari ${k.padanan.map((p) => `"${p}"`).join(", ")}`);
  if (k.kembar) catatan.push(`${angka.format(k.kembar)} teks kembar dihitung sekali`);
  if (k.takTerbaca) catatan.push(`${angka.format(k.takTerbaca)} teks tidak dihitung karena tidak ada kata yang dikenal model`);
  const isi = [
    el("h2", { className: "vonis" }, r.kalimat),
    el("p", { className: "lingkup" }, `Topik "${k.topik}": ${angka.format(r.n)} ${NAMA[k.sumber]} dari ${angka.format(nSumber)} ${k.sumber === "berita" ? "media" : "video"}, ${rentangWaktu(pakai)}.` +
      (catatan.length ? " " + catatan.map((c) => c[0].toUpperCase() + c.slice(1) + ".").join(" ") : "")),
  ];
  if (r.jenis === "sedikit") isi.push(el("p", { className: "lingkup" }, `Aplikasi ini baru menyimpulkan kalau ada minimal ${MIN_SAMPEL} teks. ` + "Coba kata yang lebih umum."), ...tombolSaran(k.saran));
  if (r.n) {
    const nama = (i) => LABEL[i][0].toUpperCase() + LABEL[i].slice(1);
    const bar = el("div", { className: "batang", role: "img", ariaLabel: LABEL.map((l, i) => `${l} ${persen[i]} persen`).join(", ") });
    r.hitung.forEach((h, i) => h && bar.append(el("span", { className: `k${i}`, style: `flex:${h} 1 0`, title: `${nama(i)}: ${angka.format(h)} (${persen[i]}%)` })));
    isi.push(bar, el("div", { className: "kolom" }, ...r.hitung.map((h, i) =>
      el("p", { className: "angka" }, el("span", { className: "nama" }, el("i", { className: `k${i}` }), nama(i)), el("b", {}, `${persen[i]}%`), el("span", { className: "kecil" }, `${angka.format(h)} ${k.sumber === "berita" ? "judul" : "komentar"}`)))));
    if (k.sumber === "berita" && nCocok && nCocok < k.butir.length) {
      const c = el("input", { type: "checkbox", checked: saring });
      c.onchange = () => { tampilHasil(k, c.checked); hasil.querySelector("input[type=checkbox]")?.focus(); };
      isi.push(el("label", { className: "saring" }, c, `Hitung hanya yang menyebut topiknya di judul (${angka.format(nCocok)} dari ${angka.format(k.butir.length)})`));
    }
    const grup = [0, 1, 2].map((i) => pakai.filter((b) => b.kelas === i).sort((a, b) => b.yakin - a.yakin));
    isi.push(el("div", { className: "contoh" }, el("div", { className: "kolom" }, ...grup.map((g, i) =>
      el("section", {}, el("h3", {}, el("i", { className: `k${i}` }), `Contoh ${LABEL[i]}`), ...(g.length ? daftar(g) : [el("p", { className: "kecil" }, "Tidak ada.")]))))));
  }
  hasil.replaceChildren(...isi);
  hasil.hidden = false;
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const topik = $("topik").value.replace(/\s+/g, " ").trim(), sumber = nilai("sumber");
  const rentang = +nilai("rentang");
  if (!topik) return;
  const nomor = ++urutan;
  gagal.hidden = hasil.hidden = true; $("kirim").disabled = true;
  try {
    const siapModel = muatModel(sumber);
    const data = sumber === "berita" ? await ambilBerita(topik, rentang, tampilStatus, MIN_SAMPEL) : await ambilKomentar(topik, tampilStatus);
    const { butir } = data;
    const m = await siapModel;
    if (nomor !== urutan) return;
    if (!butir.length) {
      tampilGagal(`Tidak ada ${NAMA[sumber]} yang ketemu untuk "${topik}".`, sumber === "berita" ? `Sudah dicari di arsip ${data.hari} hari. Coba kata atau ejaan lain.` : "Coba kata atau ejaan lain.", data.saran);
      return;
    }
    const dinilai = butir.map((b) => ({ ...b, ...m.tebak(b.teks) })).filter((b) => b.kelas !== undefined);
    tampilHasil({ ...data, topik, sumber, butir: dinilai, takTerbaca: butir.length - dinilai.length }, false);
    hasil.focus({ preventScroll: true });
    hasil.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  } catch (err) {
    if (!(err instanceof GagalSumber)) console.error(err);
    tampilGagal(err instanceof GagalSumber ? err.message : "Ada yang error di aplikasi ini.", err.saran ?? "Muat ulang halaman, lalu coba lagi.");
  } finally { tampilStatus(""); $("kirim").disabled = false; }
});
form.addEventListener("change", perbaruiKeterangan);

perbaruiKeterangan();
infoArsip().then((a) => {
  ketArsip = `Arsipnya ${Object.keys(a.hari).length} hari, terakhir diperbarui ${jamTgl.format(new Date(a.diperbarui))}.`;
  perbaruiKeterangan();
}).catch(() => {});
youtubeSiap().then((ya) => { adaYoutube = ya; $("r-komentar").disabled = !ya; perbaruiKeterangan(); });
Promise.all(["berita", "komentar"].map(muatModel)).then(([b, k]) => {
  const s = (m) => `benar ${Math.round(m.skor.akurasi * 100)}% di data uji (F1 makro ${des.format(m.skor.f1_makro)})`;
  $("ket-model").replaceChildren(
    el("b", {}, "Modelnya bisa salah."), ` Model berita ${s(b)}. Yang dinilai kabarnya baik atau buruk, bukan sikap medianya. Paling sering keliru membedakan berita netral dari yang lain. Model komentar ${s(k)} pada ulasan umum, tapi jauh lebih lemah pada komentar politik dan sindiran.`);
});
