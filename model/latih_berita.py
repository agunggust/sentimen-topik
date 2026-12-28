"""Model judul berita. Label manual cuma 680, jadi caranya dua tahap:

1. Guru : vektor kata (word2vec) dari ratusan ribu judul GDELT tanpa label, lalu regresi logistik + SVM
          di atas vektor itu, dilatih dari 680 judul berlabel.
2. Murid: regresi logistik TF-IDF yang ringan, belajar meniru tebakan guru di 60 ribu judul.
          Murid inilah yang jalan di browser.

    python tarik.py --hari 90 --ke dataset/gal      # sekali saja, sekitar 20 menit
    python model/latih_berita.py
"""
import collections, json, random, sys, warnings
from pathlib import Path
import numpy as np
from gensim.models import Word2Vec
from scipy.sparse import vstack
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import cross_val_predict
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC
import latih
from latih import Fitur, simpan_model, skor
from teks import bersih, token
import data

warnings.filterwarnings("ignore")
SINI = Path(__file__).parent
DIM, N_TIRU = 120, 60000
latih.K = 20000


def label(nama):
    d = [json.loads(b) for b in (SINI / "label" / f"berita_{nama}.jsonl").read_text(encoding="utf-8").splitlines()]
    return [x["judul"] for x in d], np.array([data.LABEL.index(x["label"]) for x in d])


def main(folder):
    judul = {}
    for f in sorted(folder.glob("20*.json")):
        for b in json.loads(f.read_text(encoding="utf-8")): judul.setdefault(bersih(b[0]), b)
    Xl, yl = label("latih"); Xu, yu = label("uji")
    for t in Xu: judul.pop(bersih(t), None)  # judul uji tidak boleh ikut dipelajari
    print(len(judul), "judul tanpa label", flush=True)
    w = Word2Vec([token(b[0] + " . " + b[3]) for b in judul.values()], vector_size=DIM, window=8, min_count=5, sg=1, epochs=4, workers=4, seed=1, sample=1e-4).wv
    total = sum(w.get_vecattr(k, "count") for k in w.index_to_key)

    def vektor(teks):
        o = np.zeros((len(teks), 2 * DIM))
        for i, t in enumerate(teks):
            W = [k for k in token(t) if k in w]
            if not W: continue
            V = np.array([w[k] / np.linalg.norm(w[k]) for k in W])
            a = np.array([1e-3 / (1e-3 + w.get_vecattr(k, "count") / total) for k in W])  # kata umum dikecilkan
            o[i] = np.r_[(V * a[:, None]).sum(0) / a.sum(), V.max(0)]
        return o

    El, Eu = vektor(Xl), vektor(Xu)
    guru = [make_pipeline(StandardScaler(), LogisticRegression(C=.005, max_iter=500)), make_pipeline(StandardScaler(), SVC(C=2, probability=True, random_state=0))]
    silang = sum(cross_val_predict(g, El, yl, cv=5, method="predict_proba") for g in guru)
    for g in guru: g.fit(El, yl)
    tebak = lambda E: sum(g.predict_proba(E) for g in guru) / 2
    pg = tebak(Eu)

    random.seed(0)
    tiru = random.sample([b[0] for b in judul.values()], min(N_TIRU, len(judul)))
    X = [bersih(t) for t in tiru + Xl]
    H = np.vstack([tebak(vektor(tiru)), np.eye(3)[yl]]); bobot = np.r_[np.ones(len(tiru)), np.full(len(Xl), 10.)]
    F = Fitur().fit(X, H.argmax(1)); A = F.transform(X); Au = F.transform([bersih(t) for t in Xu])
    murid = LogisticRegression(C=4, max_iter=60).fit(vstack([A] * 3), np.repeat([0, 1, 2], len(X)), sample_weight=np.concatenate([bobot * H[:, k] for k in range(3)]))
    langsung = LogisticRegression(C=4, max_iter=300).fit(A[len(tiru):], yl)
    p = murid.predict(Au)
    hasil = {"data": {"judul_tanpa_label": len(judul), "latih": len(Xl), "uji": len(Xu)},
             "validasi_silang_guru": skor(yl, silang.argmax(1)),
             "kandidat": {"tebak netral semua": skor(yu, np.ones(len(yu), int)), "TF-IDF langsung dari 680 label": skor(yu, langsung.predict(Au)), "guru": skor(yu, pg.argmax(1)), "murid (dipakai)": skor(yu, p)},
             "terpilih": skor(yu, p, ci=True)}
    simpan_model("berita", F, murid, hasil)
    print(json.dumps(hasil, indent=1))


if __name__ == "__main__": main(Path(sys.argv[1]) if len(sys.argv) > 1 else SINI.parent / "dataset" / "gal")
