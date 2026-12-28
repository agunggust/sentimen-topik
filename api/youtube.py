"""Perantara YouTube Data API v3. Kunci dibaca dari variabel lingkungan YT_API_KEY dan tidak pernah
dikirim ke browser. Dipakai oleh server.py (lokal) dan bisa jalan sebagai fungsi Python di Vercel.

Satu pencarian = 1 panggilan search.list (jatah bawaan 100 per hari) + maksimal 6 panggilan
commentThreads.list. Nama akun komentator tidak diteruskan dan tidak ada yang disimpan ke disk.
"""
import json, os, time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qs, urlencode, urlparse
from urllib.request import urlopen

API = "https://www.googleapis.com/youtube/v3"
JUMLAH_VIDEO, PER_VIDEO, UMUR_CACHE = 6, 100, 600
_cache = {}


class Gagal(Exception):
    def __init__(s, status, pesan, saran=""):
        s.status, s.isi = status, {"pesan": pesan, "saran": saran}


def panggil(jalur, **p):
    try:
        with urlopen(f"{API}/{jalur}?{urlencode({**p, 'key': os.environ['YT_API_KEY']})}", timeout=12) as r:
            return json.load(r)
    except HTTPError as e:
        try:
            alasan = json.load(e)["error"]["errors"][0]["reason"]
        except Exception:
            alasan = ""
        if alasan == "commentsDisabled" or e.code == 404:
            return {"items": []}
        if alasan in ("quotaExceeded", "dailyLimitExceeded", "rateLimitExceeded"):
            raise Gagal(429, "Jatah harian YouTube sudah habis.", "Jatahnya kebuka lagi tengah malam waktu Pasifik.")
        raise Gagal(502, f"YouTube menolak permintaan ({alasan or e.code}).", "Cek kunci API dan batasannya di Google Cloud.")
    except (URLError, TimeoutError):
        raise Gagal(504, "YouTube tidak menjawab.", "Coba lagi sebentar lagi.")


def cari(topik):
    kunci = " ".join(topik.lower().split())
    if kunci in _cache and time.time() - _cache[kunci][0] < UMUR_CACHE:
        return _cache[kunci][1]
    sejak = (datetime.now(timezone.utc) - timedelta(days=365)).strftime("%Y-%m-%dT%H:%M:%SZ")
    video = panggil("search", part="snippet", q=topik, type="video", maxResults=JUMLAH_VIDEO, order="relevance",
                    relevanceLanguage="id", regionCode="ID", publishedAfter=sejak, safeSearch="moderate").get("items", [])
    video = [(v["id"]["videoId"], v["snippet"]["title"]) for v in video if v.get("id", {}).get("videoId")]

    def ambil(v):
        d = panggil("commentThreads", part="snippet", videoId=v[0], maxResults=PER_VIDEO, order="relevance", textFormat="plainText")
        for i in d.get("items", []):
            k = i["snippet"]["topLevelComment"]
            yield {"id": k["id"], "video": v[0], "judul": v[1], "teks": k["snippet"]["textDisplay"][:1000], "waktu": k["snippet"]["publishedAt"]}

    with ThreadPoolExecutor(JUMLAH_VIDEO) as ex:
        komentar = [k for grup in ex.map(lambda v: list(ambil(v)), video) for k in grup]
    hasil = {"video": len(video), "komentar": komentar}
    if len(_cache) > 50:
        _cache.clear()
    _cache[kunci] = (time.time(), hasil)
    return hasil


def jawab(kueri):
    """Terima query string, balikin (status, isi)."""
    p = {k: v[0] for k, v in parse_qs(kueri).items()}
    siap = bool(os.environ.get("YT_API_KEY"))
    if "cek" in p:
        return 200, {"siap": siap}
    if not siap:
        return 503, {"pesan": "Komentar YouTube belum aktif di server ini.", "saran": "Isi YT_API_KEY dulu, caranya ada di README."}
    topik = p.get("q", "").strip()
    if not 2 <= len(topik) <= 100:
        return 400, {"pesan": "Topik harus 2 sampai 100 huruf.", "saran": ""}
    try:
        return 200, cari(topik)
    except Gagal as e:
        return e.status, e.isi


class handler(BaseHTTPRequestHandler):
    def do_GET(s):
        status, isi = jawab(urlparse(s.path).query)
        b = json.dumps(isi, ensure_ascii=False).encode()
        s.send_response(status)
        s.send_header("Content-Type", "application/json; charset=utf-8")
        s.send_header("Cache-Control", "no-store")
        s.send_header("Content-Length", str(len(b)))
        s.end_headers()
        s.wfile.write(b)

    def log_message(s, *a):
        pass
