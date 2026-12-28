// Tes pencarian dan aturan kesimpulan. Semua teks di sini karangan. Jalankan: node tests/sumber.mjs
import assert from "node:assert/strict";
import { ringkas, persenBulat } from "../docs/ringkas.js";

const HARI = {
  "2026-12-28": [["Harga BBM Shell naik", "https://www.a.id/1", "0100", ""], ["HARGA BBM SHELL NAIK!", "https://b.id/1", "0101", ""], ["Jalan rusak", "javascript:alert(1)", "0102", "warga resah"]],
  "2026-12-20": Array.from({ length: 25 }, (_, i) => [`Banjir di kota nomor ${i}`, `https://a.id/${i}`, "0000", "akibat hujan"]),
};
globalThis.fetch = async (u) => ({ ok: true, json: async () => u.includes("index") ? { diperbarui: "2026-12-28T02:00:00+00:00", hari: Object.fromEntries(Object.keys(HARI).map((h) => [h, { n: 1, sampai: "x" }])) } : HARI[/data\/(.+)\.json/.exec(u)[1]] });
const { ambilBerita, susunSyarat, cocok } = await import("../docs/sumber.js");

assert.deepEqual(susunSyarat("Makan Bergizi Gratis").syarat, [["makan bergizi gratis", "mbg"]]);
assert.deepEqual(susunSyarat('"harga beras" jakarta').syarat, [["harga beras"], ["jakarta"]]);
const s = susunSyarat("bbm swasta");
assert.ok(cocok(" harga bbm shell naik ", s.syarat)); assert.ok(cocok(" spbu vivo dijual ", s.syarat));
assert.ok(!cocok(" bank swasta naik ", s.syarat)); assert.ok(!cocok(" harga bbm pertamina ", s.syarat));

let h = await ambilBerita("bbm swasta", 1);
assert.equal(h.butir.length, 1); assert.equal(h.kembar, 1); assert.ok(h.padanan.includes("shell"));
assert.equal(h.butir[0].sumber, "a.id"); assert.equal(h.butir[0].waktu.toISOString(), "2026-12-28T01:00:00.000Z");
h = await ambilBerita("jalan rusak", 1); assert.equal(h.butir[0].tautan, null);
h = await ambilBerita("banjir", 1); assert.equal(h.butir.length, 25); assert.equal(h.dialihkan, true);
h = await ambilBerita("banjir antariksa", 1); assert.equal(h.butir.length, 0); assert.deepEqual(h.saran, [{ kata: "banjir", n: 25 }]);

const buat = (a, b, c) => [...Array(a).fill(0), ...Array(b).fill(1), ...Array(c).fill(2)];
assert.equal(ringkas([]).jenis, "kosong");
assert.equal(ringkas(buat(10, 2, 1)).jenis, "sedikit");
assert.equal(ringkas(buat(70, 20, 10)).kalimat, "Mayoritas negatif");
assert.equal(ringkas(buat(52, 48, 0)).jenis, "imbang");
assert.equal(ringkas(buat(90, 50, 60)).jenis, "terbanyak");
assert.equal(persenBulat([1 / 3, 1 / 3, 1 / 3]).reduce((a, b) => a + b), 100);
console.log("pencarian dan ringkasan ok");
