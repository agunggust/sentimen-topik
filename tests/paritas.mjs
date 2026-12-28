// Pastikan versi JavaScript kasih hasil yang sama dengan Python. Jalankan: node tests/paritas.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Model, token } from "../docs/model.js";
const baca = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url)));
for (const nama of ["berita", "komentar"]) {
  const m = new Model(baca(`../docs/model-${nama}.json`));
  for (const c of baca(`./paritas-${nama}.json`)) {
    assert.equal(token(c.teks).join(" "), c.bersih);
    const h = m.tebak(c.teks);
    if (!h) { assert.ok(c.bersih === "" || /^[^a-z]+$/.test(c.bersih), c.teks); continue; }
    c.p.forEach((v, i) => assert.ok(Math.abs(v - h.p[i]) < 0.005, `${nama} "${c.teks}" ${v} vs ${h.p[i]}`));
  }
  console.log("paritas", nama, "ok");
}
