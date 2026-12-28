"""Muat data. SmSA buat latih, sisanya cuma buat uji di luar domain."""
import os, re
import pandas as pd
AKAR = os.environ.get("DATA_DIR", "/home/claude")
SMSA = f"{AKAR}/indonlp/indonlu/dataset/smsa_doc-sentiment-prosa"
PETA = {"negative": 0, "neutral": 1, "positive": 2}
LABEL = ["negatif", "netral", "positif"]

def smsa():
    d = {}
    for s in ("train", "valid", "test"):
        x = pd.read_csv(f"{SMSA}/{s}_preprocess.tsv", sep="\t", header=None, quoting=3, names=["t", "y"])
        x["y"] = x.y.map(PETA)
        d[s] = x
    uji = set(d["test"].t) | set(d["valid"].t)
    d["train"] = d["train"][~d["train"].t.isin(uji)].drop_duplicates("t").reset_index(drop=True)
    return d["train"], d["valid"], d["test"]

def judul():
    """Judul berita CNBC Indonesia Juli 2020 - Januari 2021, label manual 3 kelas.
    Dibagi menurut waktu (70/10/20), bukan acak, supaya judul daur ulang nggak bocor ke data uji."""
    x = pd.read_excel(f"{AKAR}/ervan/ds/Master Data File Full Columns.xlsx", header=None).iloc[:, [1, 2, 4]]
    x.columns = ["w", "t", "y"]
    x["y"] = x.y.astype(str).str.strip().map({"0": 0, "-": 1, "1": 2, "0.0": 0, "1.0": 2})
    x = x.dropna(subset=["y", "t"])
    x["w"] = pd.to_datetime(x.w, errors="coerce")
    x["y"] = x.y.astype(int); x["t"] = x.t.astype(str)
    x = x.dropna().sort_values("w")
    x["k"] = x.t.str.lower().str.replace(r"[^a-z]+", " ", regex=True).str.strip()
    x = x.drop_duplicates("k").drop(columns="k").reset_index(drop=True)
    a, b = int(len(x) * .7), int(len(x) * .8)
    return x[:a], x[a:b].reset_index(drop=True), x[b:].reset_index(drop=True)

def medsos():
    """Lima set tweet/komentar Universitas Brawijaya, 2 kelas (positif/negatif)."""
    d = {}
    for n in ("tweet_sentiment_pilkada_DKI_2017", "tweet_sentiment_cellular_service_provider",
              "tweet_sentimen_tayangan_tv", "tweet_sentiment_opini_film", "komentar_instagram_cyberbullying"):
        x = pd.read_csv(f"{AKAR}/rizalespe/ds/dataset_{n}.csv", encoding="utf-8-sig")
        x = pd.DataFrame({"t": x.iloc[:, -1].astype(str), "y": x["Sentiment"].str.strip().map(PETA)}).dropna()
        x["y"] = x.y.astype(int)
        d[n.replace("tweet_sentiment_", "").replace("tweet_sentimen_", "").replace("komentar_", "")] = x
    return d
