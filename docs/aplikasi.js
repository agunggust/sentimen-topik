import { Model, LABEL } from "./model.js";
import { ambilBerita, ambilKomentar, youtubeSiap, kunciTeks, susunKueri, GagalSumber } from "./sumber.js";
import { ringkas, persenBulat, MIN_SAMPEL } from "./ringkas.js";

const $ = (id) => document.getElementById(id);
const form = $("form"), status = $("status"), gagal = $("gagal"), hasil = $("hasil");
const angka = new Intl.NumberFormat("id-ID"), des = new Intl.NumberFormat("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const tgl = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric" });
const NAMA = { berita: "judul berita", komentar: "komentar" };
const model = {};
let adaYoutube = false, urutan = 0;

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
  let t;
  if (!berita) t = "Sampai 100 komentar teratas dari tiap video, dari 6 video paling relevan dalam setahun terakhir.";
  else if (nilai("rentang") === "3hari") t = "Mencari kata aslinya di isi berita berbahasa Indonesia. Kalau terlalu sedikit, otomatis diperluas ke 3 bulan. Kadang butuh sampai 1 menit karena GDELT membatasi permintaan.";
  else t = "Mencari lewat terjemahan Inggris buatan GDELT, jadi paling cocok untuk nama orang, lembaga, atau kata dalam bahasa Inggris. Maksimal 250 berita.";
  if (berita && !adaYoutube) t += " Komentar YouTube belum aktif di halaman ini karena butuh server dengan kunci API.";
  $("ket-sumber").textContent = t;
}

function tampilStatus(t) { status.hidden = !t; status.textContent = t ? t + "..." : ""; }
function rincianTeknis(detail) {
  if (!detail?.length) return [];
  return [el("details", {}, el("summary", {}, "Detail teknis"), el("ul", {}, ...detail.map((d) =>
    el("li", {}, `${d.nama}: ${d.catatan}. `, el("a", { href: d.alamat, target: "_blank", rel: "noopener" }, "Buka permintaannya di GDELT")))))];
}
function tampilGagal(judul, saran, detail) {
  gagal.replaceChildren(el("strong", {}, judul), ...(saran ? [el("p", {}, saran)] : []), ...rincianTeknis(detail));
  gagal.hidden = false;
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
  const cocok = (b) => k.kata.every((w) => (" " + kunciTeks(b.teks) + " ").includes(" " + w));
  const nCocok = k.butir.filter(cocok).length;
  const pakai = saring ? k.butir.filter(cocok) : k.butir;
  const r = ringkas(pakai.map((b) => b.kelas)), persen = persenBulat(r.porsi);
  const nSumber = new Set(pakai.map((b) => b.sumber)).size;
  const catatan = [];
  if (k.dialihkan) catatan.push("berita 3 hari terakhir terlalu sedikit, jadi diperluas ke 3 bulan");
  if (k.kembar) catatan.push(`${angka.format(k.kembar)} teks kembar dihitung sekali`);
  if (k.takTerbaca) catatan.push(`${angka.format(k.takTerbaca)} teks tidak dihitung karena tidak ada kata yang dikenal model`);
  const isi = [
    el("h2", { className: "vonis" }, r.kalimat),
    el("p", { className: "lingkup" }, `Topik "${k.topik}": ${angka.format(r.n)} ${NAMA[k.sumber]} dari ${angka.format(nSumber)} ${k.sumber === "berita" ? "media" : "video"}, ${rentangWaktu(pakai)}.` +
      (catatan.length ? " " + catatan.map((c) => c[0].toUpperCase() + c.slice(1) + ".").join(" ") : "")),
  ];
  if (r.jenis === "sedikit") isi.push(el("p", { className: "lingkup" }, `Aplikasi ini baru menyimpulkan kalau ada minimal ${MIN_SAMPEL} teks. ` + "Coba kata yang lebih umum."));
  if (r.n) {
    const nama = (i) => LABEL[i][0].toUpperCase() + LABEL[i].slice(1);
    const bar = el("div", { className: "batang", role: "img", ariaLabel: LABEL.map((l, i) => `${l} ${persen[i]} persen`).join(", ") });
    r.hitung.forEach((h, i) => h && bar.append(el("span", { className: `k${i}`, style: `flex:${h} 1 0`, title: `${nama(i)}: ${angka.format(h)} (${persen[i]}%)` })));
    isi.push(bar, el("div", { className: "kolom" }, ...r.hitung.map((h, i) =>
      el("p", { className: "angka" }, el("span", { className: "nama" }, el("i", { className: `k${i}` }), nama(i)), el("b", {}, `${persen[i]}%`), el("span", { className: "kecil" }, `${angka.format(h)} ${k.sumber === "berita" ? "judul" : "komentar"}`)))));
    if (k.sumber === "berita" && nCocok && nCocok < k.butir.length) {
      const c = el("input", { type: "checkbox", checked: saring });
      c.onchange = () => { tampilHasil(k, c.checked); hasil.querySelector("input[type=checkbox]")?.focus(); };
      isi.push(el("label", { className: "saring" }, c, `Hitung hanya judul yang menyebut topiknya (${angka.format(nCocok)} dari ${angka.format(k.butir.length)})`));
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
  let rentang = nilai("rentang");
  if (!topik) return;
  const nomor = ++urutan;
  gagal.hidden = hasil.hidden = true; $("kirim").disabled = true;
  try {
    const siapModel = muatModel(sumber);
    const { butir, kembar, dialihkan, detail, rentang: dipakai } = sumber === "berita" ? await ambilBerita(topik, rentang, tampilStatus, MIN_SAMPEL) : await ambilKomentar(topik, tampilStatus);
    rentang = dipakai ?? rentang;
    const m = await siapModel;
    if (nomor !== urutan) return;
    if (!butir.length) {
      tampilGagal(`Tidak ada ${NAMA[sumber]} yang ketemu untuk "${topik}".`, "Coba kata lain, ejaan lain, atau nama lembaga dan tokohnya.", detail);
      return;
    }
    const dinilai = butir.map((b) => ({ ...b, ...m.tebak(b.teks) })).filter((b) => b.kelas !== undefined);
    tampilHasil({ topik, sumber, rentang, butir: dinilai, kembar, dialihkan, takTerbaca: butir.length - dinilai.length, kata: kunciTeks(susunKueri(topik)).split(" ").filter(Boolean) }, false);
    hasil.focus({ preventScroll: true });
    hasil.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  } catch (err) {
    if (!(err instanceof GagalSumber)) console.error(err);
    tampilGagal(err instanceof GagalSumber ? err.message : "Ada yang error di aplikasi ini.", err.saran ?? "Muat ulang halaman, lalu coba lagi.", err.detail ?? null);
  } finally { tampilStatus(""); $("kirim").disabled = false; }
});
form.addEventListener("change", perbaruiKeterangan);

perbaruiKeterangan();
youtubeSiap().then((ya) => { adaYoutube = ya; $("r-komentar").disabled = !ya; perbaruiKeterangan(); });
Promise.all(["berita", "komentar"].map(muatModel)).then(([b, k]) => {
  const s = (m) => `benar ${Math.round(m.skor.akurasi * 100)}% di data uji (F1 makro ${des.format(m.skor.f1_makro)})`;
  $("ket-model").replaceChildren(
    el("b", {}, "Modelnya bisa salah."), ` Model berita ${s(b)}. Ia belajar dari judul berita ekonomi yang dilabeli menurut dampaknya ke pasar, jadi berita kebijakan dan peristiwa biasa hampir selalu dihitung netral. Model komentar ${s(k)} pada ulasan umum, tapi jauh lebih lemah pada komentar politik dan sindiran.`);
});
