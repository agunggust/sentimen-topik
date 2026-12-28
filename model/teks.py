"""Praproses teks. Versi JavaScript yang sama persis ada di docs/model.js."""
import re

URL = re.compile(r"https?://\S+|www\.\S+")
TAG = re.compile(r"<[^>\s]{1,40}>")            # <br>, <USERNAME>, <URL>, dst.
SEBUT = re.compile(r"(^|[^a-z0-9_])@[a-z0-9_.]+")
PANJANG = re.compile(r"([a-z])\1{2,}")          # bagusss -> bagus
TOKEN = re.compile(r"[a-z]+(?:-[a-z]+)*|[!?]|[\U0001F300-\U0001FAFF\u2600-\u27BF]")

# Singkatan yang sering muncul di komentar -> bentuk yang dipakai data latih SmSA.
SINGKATAN = {
    "yg": "yang", "dgn": "dengan", "dg": "dengan", "utk": "untuk", "tdk": "tidak", "tak": "tidak",
    "gak": "tidak", "ga": "tidak", "gk": "tidak", "g": "tidak", "nggak": "tidak", "ngga": "tidak",
    "enggak": "tidak", "engga": "tidak", "kagak": "tidak", "kaga": "tidak", "gx": "tidak",
    "bgt": "banget", "bngt": "banget", "bgtt": "banget", "sgt": "sangat", "jg": "juga", "jgn": "jangan",
    "krn": "karena", "karna": "karena", "krna": "karena", "sy": "saya", "gw": "gue", "gua": "gue", "w": "gue",
    "lo": "lu", "loe": "lu", "elo": "lu", "km": "kamu", "kmu": "kamu", "org": "orang", "orng": "orang",
    "dr": "dari", "dri": "dari", "pd": "pada", "sdh": "sudah", "udh": "sudah", "udah": "sudah", "dah": "sudah",
    "blm": "belum", "blom": "belum", "belom": "belum", "bs": "bisa", "bsa": "bisa", "jd": "jadi", "jdi": "jadi",
    "aja": "saja", "aj": "saja", "sm": "sama", "sma": "sama", "tp": "tapi", "tpi": "tapi", "klo": "kalau",
    "kalo": "kalau", "kl": "kalau", "klu": "kalau", "bkn": "bukan", "hrs": "harus", "lg": "lagi", "lgi": "lagi",
    "bnyk": "banyak", "byk": "banyak", "skrg": "sekarang", "skrang": "sekarang", "spt": "seperti", "kyk": "kayak",
    "kaya": "kayak", "trs": "terus", "trus": "terus", "gmn": "bagaimana", "gimana": "bagaimana", "knp": "kenapa",
    "emg": "memang", "emang": "memang", "mmg": "memang", "bener": "benar", "bnr": "benar", "cuma": "cuma",
    "cm": "cuma", "dlm": "dalam", "tsb": "tersebut", "bagus2": "bagus", "mantep": "mantap", "mantul": "mantap",
    "makasih": "terima kasih", "makasi": "terima kasih", "thx": "terima kasih", "jlk": "jelek", "ancur": "hancur",
}

def token(teks: str) -> list[str]:
    t = teks.lower().replace("\u2019", "'")
    t = URL.sub(" ", t)
    t = TAG.sub(" ", t)
    t = SEBUT.sub(r"\1 ", t)
    t = PANJANG.sub(r"\1", t)
    keluar = []
    for w in TOKEN.findall(t):
        w = SINGKATAN.get(w, w)
        for bagian in w.split(" "):
            # SmSA memisahkan akhiran "nya" jadi token sendiri.
            if len(bagian) > 5 and bagian.endswith("nya") and "-" not in bagian:
                keluar += [bagian[:-3], "nya"]
            else:
                keluar.append(bagian)
    return keluar

def bersih(teks: str) -> str:
    return " ".join(token(teks))
