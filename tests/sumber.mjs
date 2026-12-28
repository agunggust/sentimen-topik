// Tes pengolahan jawaban dan ringkasan. Semua teks di sini karangan. Jalankan: node tests/sumber.mjs
import assert from "node:assert/strict";
import { olahGdelt, susunKueri } from "../docs/sumber.js";
import { ringkas, persenBulat } from "../docs/ringkas.js";

assert.equal(susunKueri('  bbm   (swasta) sourcelang:english '), "bbm swasta sourcelang english");
assert.equal(susunKueri('“makan bergizi” gratis'), '"makan bergizi" gratis');
assert.equal(susunKueri('harga "bbm'), "harga bbm");
assert.equal(susunKueri("-bbm covid-19"), "bbm covid-19");

const artikel = (title, x = {}) => ({ title, url: "https://contoh.id/a", domain: "contoh.id", seendate: "20261228T061500Z", ...x });
let h = olahGdelt(JSON.stringify({ articles: [artikel("Harga naik , warga resah"), artikel("HARGA NAIK, WARGA RESAH!"), artikel(""), artikel("Lain", { url: "javascript:alert(1)" })] }));
assert.equal(h.butir.length, 2); assert.equal(h.kembar, 1);
assert.equal(h.butir[0].teks, "Harga naik, warga resah");
assert.equal(h.butir[0].waktu.toISOString(), "2026-12-28T06:15:00.000Z");
assert.equal(h.butir[1].tautan, null);
assert.deepEqual(olahGdelt("{}"), { butir: [], kembar: 0 });
assert.equal(olahGdelt('{"articles":[{"title":"a\tb \\- c"}]}').butir.length, 1);
assert.throws(() => olahGdelt("Please limit requests to one every 5 seconds"), /membatasi/);
assert.throws(() => olahGdelt("The specified phrase is too short."), /menolak/);

const buat = (a, b, c) => [...Array(a).fill(0), ...Array(b).fill(1), ...Array(c).fill(2)];
assert.equal(ringkas([]).jenis, "kosong");
assert.equal(ringkas(buat(10, 2, 1)).jenis, "sedikit");
assert.equal(ringkas(buat(70, 20, 10)).kalimat, "Mayoritas negatif");
assert.equal(ringkas(buat(52, 48, 0)).jenis, "imbang");
assert.equal(ringkas(buat(90, 50, 60)).jenis, "terbanyak");
assert.deepEqual(persenBulat([1 / 3, 1 / 3, 1 / 3]).reduce((a, b) => a + b), 100);
console.log("sumber dan ringkasan ok");
