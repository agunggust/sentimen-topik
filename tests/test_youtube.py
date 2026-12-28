"""Tes perantara YouTube tanpa memanggil YouTube. Jalankan: python -m unittest discover -s tests"""
import io, json, os, sys, unittest
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError
sys.path.insert(0, str(Path(__file__).parent.parent / "api"))
import youtube

def salah(kode, alasan):
    return HTTPError("https://contoh?key=RAHASIA", kode, "x", {}, io.BytesIO(json.dumps({"error": {"errors": [{"reason": alasan}]}}).encode()))

def palsu(url, timeout):
    if "/search?" in url:
        return io.BytesIO(json.dumps({"items": [{"id": {"videoId": v}, "snippet": {"title": "Video " + v}} for v in ("A", "B")]}).encode())
    if "videoId=B" in url:
        raise salah(403, "commentsDisabled")
    k = {"id": "k1", "snippet": {"textDisplay": "bagus", "publishedAt": "2026-12-01T00:00:00Z", "authorDisplayName": "Nama Orang"}}
    return io.BytesIO(json.dumps({"items": [{"snippet": {"topLevelComment": k}}]}).encode())

class Tes(unittest.TestCase):
    def setUp(s): youtube._cache.clear()

    def test_tanpa_kunci(s):
        with patch.dict(os.environ, {}, clear=True):
            s.assertEqual(youtube.jawab("cek=1"), (200, {"siap": False}))
            s.assertEqual(youtube.jawab("q=bbm")[0], 503)

    def test_ambil_lewati_video_tertutup_dan_buang_nama(s):
        with patch.dict(os.environ, {"YT_API_KEY": "RAHASIA"}), patch.object(youtube, "urlopen", side_effect=palsu) as u:
            status, isi = youtube.jawab("q=bbm")
            s.assertEqual((status, isi["video"], len(isi["komentar"])), (200, 2, 1))
            s.assertNotIn("Nama Orang", json.dumps(isi)); s.assertNotIn("RAHASIA", json.dumps(isi))
            n = u.call_count; youtube.jawab("q=BBM "); s.assertEqual(u.call_count, n)

    def test_kuota_habis_dan_kunci_tidak_bocor(s):
        with patch.dict(os.environ, {"YT_API_KEY": "RAHASIA"}):
            for alasan, status in (("quotaExceeded", 429), ("keyInvalid", 502)):
                with patch.object(youtube, "urlopen", side_effect=salah(403, alasan)):
                    r = youtube.jawab("q=x1"); s.assertEqual(r[0], status); s.assertNotIn("RAHASIA", json.dumps(r))

if __name__ == "__main__": unittest.main()
