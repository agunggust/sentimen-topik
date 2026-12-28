"""Latih model komentar dari SmSA (IndoNLU) lalu ekspor ke JSON supaya jalan di browser.

    python latih.py      (DATA_DIR = folder dataset, lihat README)
"""
import json, warnings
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

def simpan_model(nama, F, m, hasil):
    """Tulis hasil uji, model JSON untuk browser, dan contoh untuk tes kesamaan Python vs JavaScript."""
    (Path(__file__).parent / f"hasil_{nama}.json").write_text(json.dumps(hasil, indent=1))
    q = lambda v: np.round(np.asarray(v) * 1000).astype(int).tolist()
    model = {"nama": nama, "kata": F.k, "huruf": F.h, "idf": q(np.r_[F.a.idf_, F.b.idf_]),
             "bobot": [q(r) for r in m.coef_], "bias": q(m.intercept_), "skala": 1000,
             "skor": {k: hasil["terpilih"][k] for k in ("n", "akurasi", "f1_makro")}}
    (WEB / f"model-{nama}.json").write_text(json.dumps(model, ensure_ascii=False, separators=(",", ":")))
    # Kalimatnya bikinan sendiri, bukan isi dataset.
    contoh = ["Harga BBM naik lagi, warga makin susah!!", "Pemerintah gelar rapat soal stok BBM di SPBU swasta", "pelayanannya bagus bgt, mantep \U0001F44D\U0001F44D",
              "Gak jelas bgt kebijakannya @menteri https://t.co/x <br> kecewaaaa", "Ekspor tumbuh 12%, rupiah menguat", "ok", "", "\U0001F621\U0001F621", "Makasih pak, sangat membantu rakyat kecil"]
    P = m.predict_proba(F.transform([bersih(t) for t in contoh]))
    (WEB.parent / "tests" / f"paritas-{nama}.json").write_text(json.dumps([{"teks": t, "bersih": bersih(t), "p": np.round(p, 4).tolist()} for t, p in zip(contoh, P)], ensure_ascii=False, indent=1))


def main():
    latih, valid, uji = data.smsa()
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
    luar = {}
    for n, d in data.medsos().items():
        p = m.predict(F.transform([bersih(t) for t in d.t]))
        luar[n] = {**skor(d.y, p, (0, 2)), "ditebak_netral": round(float((p == 1).mean()), 4)}
    hasil["luar_domain"] = luar
    simpan_model("komentar", F, m, hasil)
    print(json.dumps(hasil, indent=1))


if __name__ == "__main__": main()
