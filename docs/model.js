// Praproses dan model sentimen. Harus sama persis dengan model/teks.py dan model/latih.py,
// kesamaannya dicek di tests/paritas.mjs.
const URL_ = /https?:\/\/\S+|www\.\S+/g;
const TAG = /<[^>\s]{1,40}>/g;
const SEBUT = /(^|[^a-z0-9_])@[a-z0-9_.]+/g;
const PANJANG = /([a-z])\1{2,}/g;
const TOKEN = /[a-z]+(?:-[a-z]+)*|[!?]|[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/gu;
const SINGKATAN = new Map(Object.entries({"yg":"yang","dgn":"dengan","dg":"dengan","utk":"untuk","tdk":"tidak","tak":"tidak","gak":"tidak","ga":"tidak","gk":"tidak","g":"tidak","nggak":"tidak","ngga":"tidak","enggak":"tidak","engga":"tidak","kagak":"tidak","kaga":"tidak","gx":"tidak","bgt":"banget","bngt":"banget","bgtt":"banget","sgt":"sangat","jg":"juga","jgn":"jangan","krn":"karena","karna":"karena","krna":"karena","sy":"saya","gw":"gue","gua":"gue","w":"gue","lo":"lu","loe":"lu","elo":"lu","km":"kamu","kmu":"kamu","org":"orang","orng":"orang","dr":"dari","dri":"dari","pd":"pada","sdh":"sudah","udh":"sudah","udah":"sudah","dah":"sudah","blm":"belum","blom":"belum","belom":"belum","bs":"bisa","bsa":"bisa","jd":"jadi","jdi":"jadi","aja":"saja","aj":"saja","sm":"sama","sma":"sama","tp":"tapi","tpi":"tapi","klo":"kalau","kalo":"kalau","kl":"kalau","klu":"kalau","bkn":"bukan","hrs":"harus","lg":"lagi","lgi":"lagi","bnyk":"banyak","byk":"banyak","skrg":"sekarang","skrang":"sekarang","spt":"seperti","kyk":"kayak","kaya":"kayak","trs":"terus","trus":"terus","gmn":"bagaimana","gimana":"bagaimana","knp":"kenapa","emg":"memang","emang":"memang","mmg":"memang","bener":"benar","bnr":"benar","cuma":"cuma","cm":"cuma","dlm":"dalam","tsb":"tersebut","bagus2":"bagus","mantep":"mantap","mantul":"mantap","makasih":"terima kasih","makasi":"terima kasih","thx":"terima kasih","jlk":"jelek","ancur":"hancur"}));

export const LABEL = ["negatif", "netral", "positif"];

export function token(teks) {
  const t = teks.toLowerCase().replaceAll("\u2019", "'").replace(URL_, " ").replace(TAG, " ")
    .replace(SEBUT, "$1 ").replace(PANJANG, "$1");
  const keluar = [];
  for (const mentah of t.match(TOKEN) ?? []) {
    for (const w of (SINGKATAN.get(mentah) ?? mentah).split(" ")) {
      if (w.length > 5 && w.endsWith("nya") && !w.includes("-")) keluar.push(w.slice(0, -3), "nya");
      else keluar.push(w);
    }
  }
  return keluar;
}

const tambah = (m, k) => k !== undefined && m.set(k, (m.get(k) ?? 0) + 1);

export class Model {
  constructor(json) {
    Object.assign(this, json);
    this.iKata = new Map(json.kata.map((k, i) => [k, i]));
    this.iHuruf = new Map(json.huruf.map((k, i) => [k, i + json.kata.length]));
  }
  // Balikin null kalau tidak ada satu pun kata yang dikenal model.
  tebak(teks) {
    const tok = token(teks), kata = new Map(), huruf = new Map();
    tok.forEach((w, i) => {
      tambah(kata, this.iKata.get(w));
      if (i) tambah(kata, this.iKata.get(tok[i - 1] + " " + w));
      const h = [..." " + w + " "];
      for (let n = 3; n <= 5; n++) {
        if (h.length <= n) { tambah(huruf, this.iHuruf.get(h.join(""))); break; }
        for (let j = 0; j + n <= h.length; j++) tambah(huruf, this.iHuruf.get(h.slice(j, j + n).join("")));
      }
    });
    if (!kata.size && !huruf.size) return null;
    const z = this.bias.map((b) => b / this.skala);
    for (const blok of [kata, huruf]) {
      let norma = 0;
      for (const [i, c] of blok) { const v = (1 + Math.log(c)) * this.idf[i] / this.skala; blok.set(i, v); norma += v * v; }
      norma = Math.sqrt(norma) || 1;
      for (const [i, v] of blok) for (let k = 0; k < 3; k++) z[k] += (v / norma) * this.bobot[k][i] / this.skala;
    }
    const maks = Math.max(...z), e = z.map((v) => Math.exp(v - maks)), jumlah = e[0] + e[1] + e[2];
    const p = e.map((v) => v / jumlah), kelas = p.indexOf(Math.max(...p));
    return { kelas, yakin: p[kelas], p };
  }
}
