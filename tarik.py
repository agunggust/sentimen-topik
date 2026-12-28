"""Tarik judul berita berbahasa Indonesia dari GDELT Article List ke docs/data/.

GDELT menerbitkan satu berkas per menit (UTC) berisi semua artikel baru dari seluruh dunia, lengkap dengan
judul asli, ringkasan, tautan, dan bahasanya. Skrip ini cuma menyimpan yang berbahasa Indonesia, sekitar
3 ribu artikel per hari. Tidak perlu kunci API dan tidak perlu pustaka tambahan.

    python tarik.py              # 30 hari terakhir, sekitar 15 detik per hari. Berikutnya cuma ambil yang baru
    python tarik.py --hari 7     # lebih cepat untuk coba-coba

GDELT: https://www.gdeltproject.org/  (data boleh dipakai dan disebar ulang dengan menyebut sumbernya)
"""
import argparse, gzip, json, re, time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import urlopen

SUMBER = "https://storage.googleapis.com/data.gdeltproject.org/gdeltv3/gal/{}.gal.json.gz"
TUJUAN = Path(__file__).parent / "docs" / "data"
UTC = timezone.utc
EKOR = re.compile(r"\s+(?:[-|–—:]|::)\s+([^-|–—]{2,45})$")
# Halaman tebak angka, judi, dan halaman kumpulan tag bukan berita.
BUANG = re.compile(r"prediksi syair|togel|slot gacor|situs (judi|slot)|bandar (judi|bola)|agen bola|^#|^berita\b.{0,60}\b(hari ini|terkini|terbaru)\b|kabar terbaru terkini", re.I)

rapat = lambda s: re.sub(r"[^a-z0-9]", "", s.lower())


def bersih_judul(judul, domain, media=""):
    """Buang nama media di ujung judul, misalnya "... - merdeka.com" atau "... : Okezone News"."""
    j = re.sub(r"\s+", " ", judul).strip()
    bagian = [b for b in re.split(r"[^a-z0-9]+", domain.lower()) if len(b) > 3 and b != "news"]
    inti, media = rapat(domain), rapat(media)
    while m := EKOR.search(j):
        e = rapat(re.sub(r"\.(com|co\.id|id|net)\b", "", m[1].lower()))
        nama_media = e and (e in inti or (media and len(e) > 3 and (e in media or media in e))
                            or any(b in e for b in bagian) or re.fullmatch(r"page\d+|halaman\d+|\w*news\w*", e))
        if not nama_media: break
        j = j[:m.start()].rstrip()
    return j


def ambil_menit(t):
    """Satu berkas menitan. Menit tanpa berkas itu wajar (404)."""
    for coba in range(4):
        try:
            with urlopen(SUMBER.format(t.strftime("%Y%m%d%H%M00")), timeout=30) as r:
                isi = gzip.decompress(r.read())
            break
        except HTTPError as e:
            if e.code == 404: return []
        except (OSError, EOFError): pass
        time.sleep(1 + coba * 2)
    else:
        raise RuntimeError(f"Gagal mengambil {t:%Y-%m-%d %H:%M} UTC setelah 4 kali dicoba")
    keluar = []
    for baris in isi.splitlines():
        if b'"lang": "id"' not in baris: continue
        try: a = json.loads(baris)
        except ValueError: continue
        judul = bersih_judul(a.get("title") or "", a.get("domain") or "", a.get("outletName") or "")
        if len(judul.split()) < 4 or BUANG.search(judul) or not str(a.get("url", "")).startswith("http"): continue
        keluar.append([judul, a["url"], t.strftime("%H%M"), re.sub(r"\s+", " ", a.get("desc") or "").strip()[:140]])
    return keluar


def tulis(p, isi):
    s = p.with_suffix(".tmp"); s.write_text(json.dumps(isi, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"); s.replace(p)


def main(hari, tujuan=TUJUAN):
    tujuan.mkdir(parents=True, exist_ok=True)
    kini = datetime.now(UTC).replace(second=0, microsecond=0) - timedelta(minutes=5)
    f = tujuan / "index.json"
    indeks = json.loads(f.read_text(encoding="utf-8")) if f.exists() else {"hari": {}}
    daftar = indeks["hari"]
    for mundur in range(hari):
        tgl = (kini - timedelta(days=mundur)).date(); nama = tgl.isoformat(); berkas = tujuan / f"{nama}.json"
        awal = datetime(tgl.year, tgl.month, tgl.day, tzinfo=UTC); akhir = min(awal + timedelta(days=1), kini)
        lama = json.loads(berkas.read_text(encoding="utf-8")) if berkas.exists() and nama in daftar else []
        mulai = datetime.fromisoformat(daftar[nama]["sampai"]) if lama else awal
        if mulai >= akhir: continue
        t0 = time.time()
        with ThreadPoolExecutor(12) as ex:
            baru = ex.map(ambil_menit, [mulai + timedelta(minutes=i) for i in range(int((akhir - mulai).total_seconds() // 60))])
            unik = {rapat(b[0]): b for b in lama}
            for grup in baru:
                for b in grup: unik.setdefault(rapat(b[0]), b)
        tulis(berkas, list(unik.values()))
        daftar[nama] = {"n": len(unik), "sampai": akhir.isoformat()}
        tulis(f, indeks)
        print(f"{nama}: {len(unik)} artikel ({time.time() - t0:.0f} detik)", flush=True)
    batas = (kini - timedelta(days=hari - 1)).date().isoformat()
    for nama in [n for n in daftar if n < batas]:
        (tujuan / f"{nama}.json").unlink(missing_ok=True); del daftar[nama]
    indeks["hari"] = dict(sorted(daftar.items(), reverse=True)); indeks["diperbarui"] = kini.isoformat()
    tulis(f, indeks)
    print(f"Selesai: {len(daftar)} hari, {sum(h['n'] for h in daftar.values())} artikel")


if __name__ == "__main__":
    p = argparse.ArgumentParser(); p.add_argument("--hari", type=int, default=30); p.add_argument("--ke", type=Path, default=TUJUAN)
    a = p.parse_args(); main(a.hari, a.ke)
