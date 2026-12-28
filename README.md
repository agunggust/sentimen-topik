# Sentimen Topik

Tulis satu topik, aplikasi menarik judul berita atau komentar publik tentang topik itu saat itu juga, lalu menghitung berapa yang positif, netral, dan negatif. Model sentimennya jalan di browser.

Proyek ini lanjutan dari topik skripsi saya, analisis sentimen terhadap kebijakan pembatasan stok BBM di SPBU swasta dengan LSTM. Skripsi itu meneliti satu kebijakan. Aplikasi ini memperluas pertanyaannya ke topik apa pun. **Model di sini dilatih baru dan bukan model skripsi.**

> Status 28 Desember 2026: tampilan, perhitungan, dan penanganan error sudah dites dengan data simulasi. Penarikan langsung dari GDELT dan YouTube dengan kunci asli belum dites.

## Hasil utama

| Model | Dipakai untuk | Data uji | Akurasi | F1 makro |
| --- | --- | ---: | ---: | ---: |
| Berita | Judul berita | 6.309 judul | 85,1% | 0,729 (95% CI 0,712 sampai 0,744) |
| Komentar | Komentar YouTube | 500 teks | 81,6% | 0,767 (95% CI 0,725 sampai 0,806) |

- **Satu model tidak cukup.** Model yang dilatih dari ulasan cuma dapat F1 0,35 di judul berita. Model yang dilatih dari judul berita dapat 0,73. Karena itu ada dua model.
- **LSTM tidak lebih baik di data ini.** Di judul berita skornya setara (0,724 lawan 0,729). Di komentar LSTM kalah (0,656 lawan 0,767). Model yang dipakai cuma sekitar 420 KB per berkas, jadi bisa jalan di browser tanpa server.
- **Porsi per topik cukup dekat.** Pada 25 topik di data uji berita dengan minimal 20 judul, porsi tebakan rata-rata meleset 3,8 poin persen dari label manusia, dan sentimen terbanyaknya sama di 25 topik. Ini untuk berita ekonomi 2020 sampai 2021, bukan jaminan untuk berita sekarang.

## Perbandingan model

F1 makro di data uji. Skor validasinya ada di `model/hasil_*.json`.

| Model | Berita | Komentar |
| --- | ---: | ---: |
| Selalu tebak kelas terbanyak | 0,284 | 0,196 |
| Naive Bayes | 0,711 | 0,614 |
| BiLSTM | 0,724 | 0,656 |
| **Regresi logistik (dipakai)** | **0,729** | **0,767** |
| SVM linear | 0,731 | 0,770 |

SVM linear unggul tipis, tapi selisihnya jauh di dalam rentang ketidakpastian. Regresi logistik dipilih karena menghasilkan probabilitas yang bisa ditampilkan sebagai keyakinan model.

Sebagai pembanding, [makalah IndoNLU](https://arxiv.org/abs/2009.05387) melaporkan F1 92,72 untuk IndoBERT Large pada data SmSA yang sama. Model bahasa besar jelas lebih akurat, tapi terlalu berat untuk dijalankan di browser. IndoBERT tidak saya latih ulang di sini.

### Di luar domain latihnya

Model komentar diuji juga ke lima set tweet dan komentar yang cuma punya label positif dan negatif. Tebakan "netral" otomatis dihitung salah.

| Data | n | Akurasi | Ditebak netral |
| --- | ---: | ---: | ---: |
| Pilkada DKI 2017 | 900 | 40,7% | 42,0% |
| Acara TV | 400 | 65,5% | 18,8% |
| Layanan seluler | 300 | 66,7% | 15,3% |
| Komentar Instagram (perundungan) | 400 | 70,3% | 0,8% |
| Opini film | 200 | 76,0% | 2,5% |

Komentar politik adalah titik terlemahnya. Hasil untuk topik kebijakan dan politik perlu dibaca hati-hati.

## Sumber data

| | Judul berita | Komentar YouTube |
| --- | --- | --- |
| Penyedia | [GDELT Project](https://www.gdeltproject.org/) | [YouTube Data API v3](https://developers.google.com/youtube/v3/determine_quota_cost) |
| Kunci API | Tidak perlu | Perlu, disimpan di server |
| Jangkauan | 3 hari (mencari kata asli di isi berita) atau 3 bulan (mencari di terjemahan Inggris) | 6 video paling relevan dalam setahun, sampai 100 komentar per video |
| Batas | 1 permintaan per 5 detik, kadang lebih ketat | 100 pencarian per hari |
| Artinya | Nada judul yang ditulis media, **bukan pendapat masyarakat** | Pendapat orang yang berkomentar di video itu, bukan seluruh masyarakat |

GDELT sering menolak permintaan dengan kode 429, dan jawaban itu tidak membawa izin CORS, jadi di browser kelihatan seperti koneksi putus. Aplikasi mencoba ulang sampai 3 kali dengan jeda, menyimpan jawaban selama 15 menit, dan menampilkan detail teknisnya kalau tetap gagal. Kalau berita 3 hari terakhir kurang dari 20, pencarian otomatis diperluas ke 3 bulan.

## Cara kerjanya

1. Teks yang sama persis dihitung sekali. Berita sindikasi sering muncul di banyak media.
2. Teks dirapikan: tautan dan nama akun dibuang, singkatan umum seperti "yg" dan "bgt" dipanjangkan.
3. Teks diubah jadi 15.000 fitur TF-IDF dari kata (1 sampai 2 kata) dan potongan huruf (3 sampai 5 huruf), lalu dinilai regresi logistik.
4. Aplikasi menyebut "mayoritas" hanya kalau porsinya lebih dari 50% dan selisihnya dengan peringkat kedua lebih besar dari ketidakpastian sampel (95%). Kalau tidak, hasilnya "paling banyak" atau "belum jelas". Di bawah 20 teks, aplikasi tidak menyimpulkan.

## Keterbatasan

- Label berita dibuat menurut dampaknya ke pasar saham. Berita kebijakan atau peristiwa biasa hampir selalu berlabel netral. Contohnya, 63 judul tentang BBM di data uji semuanya berlabel netral.
- Model berita melewatkan banyak berita negatif. Porsi negatif di data uji 12,0%, tebakannya 7,9%.
- Data latih berita berasal dari satu media, Juli 2020 sampai November 2020. Istilah baru belum dikenal.
- Emoji, sindiran, dan bahasa daerah belum ditangani dengan baik.
- Ketidakpastian yang dihitung aplikasi cuma dari jumlah sampel, belum termasuk kesalahan model.

## Jalankan

Butuh Python 3.10 ke atas. Aplikasinya tidak butuh pustaka tambahan.

```bash
python server.py
```

Buka http://localhost:8000. Untuk mengaktifkan komentar YouTube, buat kunci YouTube Data API v3 di Google Cloud, lalu isi variabel lingkungannya sebelum menjalankan server:

```bash
export YT_API_KEY="kunci-kamu"      # Windows PowerShell: $env:YT_API_KEY="kunci-kamu"
python server.py
```

Jangan simpan kunci di repo. [Kebijakan YouTube](https://developers.google.com/youtube/terms/developer-policies) melarangnya, dan siapa pun bisa memakainya.

### Taruh online

- **Berita saja:** GitHub Pages dari folder `docs/`.
- **Berita dan komentar:** Vercel. Halamannya ada di `docs/`, perantara YouTube ada di `api/youtube.py`, kuncinya diisi sebagai environment variable `YT_API_KEY`. Konfigurasi ini belum dites.

Sebelum fitur komentar dibuka untuk umum, baca [kebijakan metrik turunan YouTube](https://developers.google.com/youtube/terms/derived-metrics-policy). Analisis sentimen komentar diperbolehkan dengan syarat, termasuk formulir persetujuan yang harus diisi pemilik proyek, dan tidak boleh dipakai menebak hal sensitif seperti pandangan politik penonton.

## Latih ulang

```bash
pip install -r model/requirements.txt
export DATA_DIR="$PWD/dataset"
git clone --depth 1 https://github.com/IndoNLP/indonlu "$DATA_DIR/indonlp/indonlu"
git clone --depth 1 https://github.com/ervandioirzky/analisis-sentimen-indonesia "$DATA_DIR/ervan/ds"
git clone --depth 1 https://github.com/rizalespe/Dataset-Sentimen-Analisis-Bahasa-Indonesia "$DATA_DIR/rizalespe/ds"
cd model && python latih.py && python latih_lstm.py berita && python latih_lstm.py komentar
```

Angka lengkapnya ada di `model/hasil_*.json`. Data berita dibagi menurut waktu, bukan acak, supaya judul daur ulang tidak bocor ke data uji.

## Tes

```bash
node tests/paritas.mjs                  # hasil JavaScript sama dengan Python
node tests/sumber.mjs                   # pengolahan data dan aturan kesimpulan
python -m unittest discover -s tests    # perantara YouTube
```

## Data dan rujukan

Dataset tidak disertakan di repo ini, cuma bobot model hasil latihannya.

- **SmSA** (latih dan uji model komentar): [IndoNLU](https://github.com/IndoNLP/indonlu), Wilie dkk. (2020), dan Purwarianti dan Crisdayanti (2019). Lisensi menurut [SEACrowd](https://huggingface.co/datasets/SEACrowd/smsa): CC BY-SA 4.0.
- **Judul CNBC Indonesia** (latih dan uji model berita): [ervandioirzky/analisis-sentimen-indonesia](https://github.com/ervandioirzky/analisis-sentimen-indonesia). Repo sumbernya tidak mencantumkan lisensi.
- **Tweet dan komentar Instagram** (cuma untuk uji): [rizalespe/Dataset-Sentimen-Analisis-Bahasa-Indonesia](https://github.com/rizalespe/Dataset-Sentimen-Analisis-Bahasa-Indonesia), kutipan artikelnya ada di repo itu.
