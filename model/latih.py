"""Latih dua model ringan lalu ekspor ke JSON supaya jalan langsung di browser.

berita   : judul berita (CNBC Indonesia, label manual)      -> dipakai buat judul dari GDELT
komentar : ulasan dan komentar (SmSA, IndoNLU)              -> dipakai buat komentar YouTube

Pakai: python latih.py            (DATA_DIR = folder tempat dataset di-clone, lihat README)
"""
import json, sys, warnings
from pathlib import Path
import numpy as np
from scipy.sparse import hstack
from sklearn.dummy import DummyClassifier
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.feature_selection import chi2
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, confusion_matrix, f1_score
from sklearn.naive_bayes import ComplementNB
from sklearn.svm import LinearSVC
from teks import bersih
import data

warnings.filterwarnings("ignore")
WEB = Path(__file__).parent.parent / "docs"
K, C = 15000, 4

def vek(jenis, kosa=None, min_df=1):
    if jenis == "kata":
        return TfidfVectorizer(token_pattern=r"\S+", ngram_range=(1, 2), sublinear_tf=True, vocabulary=kosa, min_df=min_df)
    return TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5), sublinear_tf=True, vocabulary=kosa, min_df=min_df)

class Fitur:
    """Pilih K fitur terbaik (chi-square) dari kata 1-2 gram dan potongan huruf 3-5, lalu hitung TF-IDF."""
    def fit(s, X, y):
        a, b = vek("kata", min_df=2), vek("huruf", min_df=5)
        M = hstack([a.fit_transform(X), b.fit_transform(X)]).tocsr()
        nama = [("k", n) for n in a.get_feature_names_out()] + [("h", n) for n in b.get_feature_names_out()]
        pilih = sorted(np.argsort(-chi2(M, y)[0])[:K])
        s.k = [nama[i][1] for i in pilih if nama[i][0] == "k"]; s.h = [nama[i][1] for i in pilih if nama[i][0] == "h"]
        s.a, s.b = vek("kata", s.k).fit(X), vek("huruf", s.h).fit(X)
        return s
    def transform(s, X): return hstack([s.a.transform(X), s.b.transform(X)]).tocsr()

def skor(y, p, lab=(0, 1, 2), ci=False):
    y, p = np.asarray(y), np.asarray(p)
    h = {"n": len(y), "akurasi": round(accuracy_score(y, p), 4), "f1_makro": round(f1_score(y, p, average="macro", labels=list(lab)), 4)}
    if ci:
        r = np.random.default_rng(0); f = []
        for _ in range(500):
            i = r.integers(0, len(y), len(y)); f.append(f1_score(y[i], p[i], average="macro"))
        h["f1_ci95"] = [round(float(v), 4) for v in np.percentile(f, [2.5, 97.5])]
        h["f1_per_kelas"] = [round(float(v), 4) for v in f1_score(y, p, average=None)]
        h["matriks"] = confusion_matrix(y, p).tolist()
        h["porsi_asli"] = np.round(np.bincount(y, minlength=3) / len(y), 4).tolist()
        h["porsi_tebakan"] = np.round(np.bincount(p, minlength=3) / len(p), 4).tolist()
    return h

TOPIK = ("bbm pertamina vaksin rupiah ihsg emas bank jokowi pajak listrik ekspor impor utang inflasi umkm bansos subsidi "
         "pln garuda minyak batubara sawit china amerika banjir pesawat mobil properti buruh gaji startup investasi bumn "
         "resesi saham asuransi").split()

def uji_topik(uji, p):
    """Yang dipakai aplikasi adalah porsi per topik, jadi itu juga diuji: seberapa jauh porsi tebakan dari porsi label."""
    baris = []
    for t in TOPIK:
        i = np.flatnonzero(uji.t.str.lower().str.contains(rf"\b{t}\b"))
        if len(i) < 20: continue
        a, b = (np.bincount(np.asarray(v)[i], minlength=3) for v in (uji.y, p))
        baris.append({"topik": t, "n": len(i), "label": a.tolist(), "tebakan": b.tolist(), "selisih_porsi": round(float(np.abs(a - b).mean() / len(i)), 4), "teratas_sama": bool(a.argmax() == b.argmax())})
    return {"jumlah_topik": len(baris), "rata_selisih_porsi": round(float(np.mean([b["selisih_porsi"] for b in baris])), 4),
            "teratas_sama": sum(b["teratas_sama"] for b in baris), "rincian": baris}

def main(nama):
    latih, valid, uji = data.judul() if nama == "berita" else data.smsa()
    X, Xv, Xu = ([bersih(t) for t in d.t] for d in (latih, valid, uji))
    F = Fitur().fit(X, latih.y); A, Av, Au = F.transform(X), F.transform(Xv), F.transform(Xu)
    kandidat = {"tebak kelas terbanyak": DummyClassifier(), "naive bayes": ComplementNB(),
                "svm linear": LinearSVC(C=.5), "regresi logistik": LogisticRegression(C=C, max_iter=300)}
    hasil = {"data": {"latih": len(X), "valid": len(Xv), "uji": len(Xu)}, "kandidat": {}}
    for n, m in kandidat.items():
        m.fit(A, latih.y)
        hasil["kandidat"][n] = {"valid": skor(valid.y, m.predict(Av)), "uji": skor(uji.y, m.predict(Au))}
    m = kandidat["regresi logistik"]
    hasil["terpilih"] = skor(uji.y, m.predict(Au), ci=True)
    if nama == "berita": hasil["per_topik"] = uji_topik(uji, m.predict(Au))
    luar = {}
    if nama == "komentar":
        for n, d in data.medsos().items():
            p = m.predict(F.transform([bersih(t) for t in d.t]))
            luar[n] = {**skor(d.y, p, (0, 2)), "ditebak_netral": round(float((p == 1).mean()), 4)}
        d = data.judul()[2]; luar["judul_berita"] = skor(d.y, m.predict(F.transform([bersih(t) for t in d.t])))
    else:
        d = data.smsa()[2]; luar["smsa"] = skor(d.y, m.predict(F.transform([bersih(t) for t in d.t])))
    hasil["luar_domain"] = luar
    (Path(__file__).parent / f"hasil_{nama}.json").write_text(json.dumps(hasil, indent=1))
    q = lambda v: np.round(np.asarray(v) * 1000).astype(int).tolist()
    model = {"nama": nama, "kata": F.k, "huruf": F.h, "idf": q(np.r_[F.a.idf_, F.b.idf_]),
             "bobot": [q(r) for r in m.coef_], "bias": q(m.intercept_), "skala": 1000,
             "skor": {k: hasil["terpilih"][k] for k in ("n", "akurasi", "f1_makro")}}
    (WEB / f"model-{nama}.json").write_text(json.dumps(model, ensure_ascii=False, separators=(",", ":")))
    # Contoh prediksi buat tes kesamaan Python vs JavaScript. Kalimatnya bikinan sendiri, bukan isi dataset.
    contoh = ["Harga BBM naik lagi, warga makin susah!!", "Pemerintah gelar rapat soal stok BBM di SPBU swasta", "pelayanannya bagus bgt, mantep 👍👍",
              "Gak jelas bgt kebijakannya @menteri https://t.co/x <br> kecewaaaa", "Ekspor tumbuh 12%, rupiah menguat", "ok", "", "😡😡", "Makasih pak, sangat membantu rakyat kecil"]
    P = m.predict_proba(F.transform([bersih(t) for t in contoh]))
    (Path(__file__).parent.parent / "tests" / f"paritas-{nama}.json").write_text(json.dumps([{"teks": t, "bersih": bersih(t), "p": np.round(p, 4).tolist()} for t, p in zip(contoh, P)], ensure_ascii=False, indent=1))
    print(json.dumps(hasil))
    for t, p in zip(contoh, P): print(np.round(p, 2), t)

if __name__ == "__main__":
    for n in sys.argv[1:] or ("berita", "komentar"): main(n)
