"""Tes pembersihan judul. Jalankan: python -m unittest discover -s tests"""
import sys, unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent.parent))
from tarik import BUANG, bersih_judul

class Tes(unittest.TestCase):
    def test_nama_media_dibuang(s):
        for judul, domain, media in (("Harga beras turun - merdeka.com", "merdeka.com", "merdeka.com"), ("Harga beras turun : Okezone News", "news.okezone.com", ""),
                                     ("Harga beras turun | Liputan6.com - Page 15", "liputan6.com", ""), ("Harga beras turun - ANTARA News", "antaranews.com", "Antara News")):
            s.assertEqual(bersih_judul(judul, domain, media), "Harga beras turun")
    def test_isi_judul_aman(s):
        for j in ("Persib Bandung vs Persija - Laga Panas", "Menang 3-1, Timnas Melaju", "KPK: Dua Pejabat Diperiksa"):
            s.assertEqual(bersih_judul(j, "contoh.id", "Contoh"), j)
    def test_bukan_berita(s):
        s.assertTrue(BUANG.search("Prediksi Syair Hari Ini")); s.assertTrue(BUANG.search("Berita Banjir Hari Ini"))
        s.assertFalse(BUANG.search("Banjir Hari Ini Rendam Tiga Desa"))

if __name__ == "__main__": unittest.main()
