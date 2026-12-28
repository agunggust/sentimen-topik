// Hitung ringkasan. Dipisah dari tampilan supaya gampang dites.
import { LABEL } from "./model.js";
export const MIN_SAMPEL = 20;

export function ringkas(kelas) {
  const hitung = [0, 0, 0];
  for (const k of kelas) hitung[k]++;
  const n = kelas.length, porsi = hitung.map((h) => (n ? h / n : 0));
  const urut = [0, 1, 2].sort((a, b) => hitung[b] - hitung[a]);
  const [a, b] = urut, beda = porsi[a] - porsi[b];
  const galat = n ? 1.96 * Math.sqrt((porsi[a] + porsi[b] - beda ** 2) / n) : 1;
  let jenis, kalimat;
  if (!n) { jenis = "kosong"; kalimat = "Tidak ada yang bisa dihitung"; }
  else if (n < MIN_SAMPEL) { jenis = "sedikit"; kalimat = "Datanya terlalu sedikit untuk disimpulkan"; }
  else if (beda <= galat) { jenis = "imbang"; kalimat = `Belum jelas, ${LABEL[a]} dan ${LABEL[b]} hampir seimbang`; }
  else if (porsi[a] > 0.5) { jenis = "mayoritas"; kalimat = `Mayoritas ${LABEL[a]}`; }
  else { jenis = "terbanyak"; kalimat = `Paling banyak ${LABEL[a]}, tapi tidak sampai setengah`; }
  return { n, hitung, porsi, jenis, kalimat, teratas: a };
}

// Persen bulat yang jumlahnya selalu 100.
export function persenBulat(porsi) {
  if (!porsi.some(Boolean)) return [0, 0, 0];
  const x = porsi.map((p) => p * 100), r = x.map(Math.floor);
  let sisa = 100 - r.reduce((a, b) => a + b, 0);
  for (const i of x.map((_, i) => i).sort((i, j) => (x[j] - r[j]) - (x[i] - r[i]))) if (sisa-- > 0) r[i]++;
  return r;
}
