"""BiLSTM pembanding (metode yang sama keluarganya dengan skripsi, tapi model baru).
Pakai: python latih_lstm.py komentar|berita"""
import collections, json, random, sys, time
import numpy as np, torch
from torch import nn
from sklearn.metrics import accuracy_score, f1_score
from teks import token
import data

mode = sys.argv[1]; EPOCH = 10
torch.manual_seed(0); random.seed(0); torch.set_num_threads(2)
latih, valid, uji = data.smsa() if mode == "komentar" else data.judul()
T = [token(t) for t in latih.t]
hit = collections.Counter(w for t in T for w in t)
V = {w: i + 2 for i, w in enumerate(sorted(w for w, c in hit.items() if c > 1))}

def enc(ts, L=80):
    ids = [([V.get(w, 1) for w in t] or [1])[:L] for t in ts]
    o = np.zeros((len(ids), max(map(len, ids))), int)
    for i, s in enumerate(ids): o[i, :len(s)] = s
    return torch.tensor(o)

class BiLSTM(nn.Module):
    def __init__(s, d=100, h=64):
        super().__init__()
        s.e = nn.Embedding(len(V) + 2, d, padding_idx=0)
        s.l = nn.LSTM(d, h, batch_first=True, bidirectional=True)
        s.d = nn.Dropout(.4); s.o = nn.Linear(4 * h, 3)
    def forward(s, x):
        m = (x > 0).float().unsqueeze(-1)
        h, _ = s.l(s.d(s.e(x)))
        return s.o(s.d(torch.cat([(h * m).sum(1) / m.sum(1), (h * m - 1e4 * (1 - m)).amax(1)], 1)))

y = torch.tensor(latih.y.values)
bobot = (len(y) / (3 * torch.bincount(y).float())) ** (1 if mode == "komentar" else .5)

def bikin_batch():
    """Acak dulu, baru urutkan panjang per 1280 baris. Kalau diurutkan total, isi batch jadi berat sebelah."""
    acak = random.sample(range(len(T)), len(T)); keluar = []
    for i in range(0, len(acak), 1280):
        blok = sorted(acak[i:i + 1280], key=lambda j: len(T[j]))
        keluar += [blok[k:k + 64] for k in range(0, len(blok), 64)]
    random.shuffle(keluar)
    return keluar
net = BiLSTM(); opt = torch.optim.Adam(net.parameters(), 2e-3); lf = nn.CrossEntropyLoss(weight=bobot)

def tebak(ts):
    net.eval(); ts = [token(t) for t in ts]
    with torch.no_grad():
        return np.concatenate([net(enc(ts[i:i + 128])).argmax(1).numpy() for i in range(0, len(ts), 128)])

terbaik, bobot_terbaik, t0 = 0, None, time.time()
for ep in range(EPOCH):
    net.train()
    for b in bikin_batch():
        opt.zero_grad(); lf(net(enc([T[i] for i in b])), y[b]).backward()
        nn.utils.clip_grad_norm_(net.parameters(), 1); opt.step()
    f = f1_score(valid.y, tebak(valid.t), average="macro")
    print(ep, round(f, 4), f"{time.time() - t0:.0f}s", flush=True)
    if f > terbaik: terbaik, bobot_terbaik = f, {k: v.clone() for k, v in net.state_dict().items()}
net.load_state_dict(bobot_terbaik)
hasil = {"parameter": sum(p.numel() for p in net.parameters())}
sets = {"valid": valid, "uji": uji, **(data.medsos() if mode == "komentar" else {})}
for n, d in sets.items():
    p = tebak(d.t); lab = sorted(set(d.y))
    hasil[n] = {"akurasi": round(accuracy_score(d.y, p), 4), "f1_makro": round(f1_score(d.y, p, average="macro", labels=lab), 4)}
json.dump(hasil, open(__file__.replace("latih_lstm.py", f"hasil_lstm_{mode}.json"), "w"), indent=1); print(hasil)
