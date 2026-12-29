# Sentimen Topik

Tulis satu topik, aplikasi mencari judul berita Indonesia tentang topik itu, lalu menghitung berapa yang positif, netral, dan negatif. Pencarian dan model sentimennya jalan di browser, tanpa kunci API.

**Coba langsung:** https://agunggust.github.io/sentimen-topik/

Proyek ini lanjutan dari topik skripsi saya, analisis sentimen terhadap kebijakan pembatasan stok BBM di SPBU swasta dengan LSTM. Skripsi itu meneliti satu kebijakan. Aplikasi ini memperluas pertanyaannya ke topik apa pun. **Model di sini dilatih baru dan bukan model skripsi.**

## Hasil utama

| Model | Dipakai untuk | Data uji | Akurasi | F1 makro (95% CI) |
| --- | --- | ---: | ---: | ---: |
| Berita | Judul berita | 260 judul Desember 2026 | 76,5% | 0,747 (0,688 sampai 0,798) |
| Komentar | Komentar YouTube | 500 teks SmSA | 81,6% | 0,767 (0,725 sampai 0,806) |

- **Skor tinggi di data lama tidak menjamin apa-apa.** Versi pertama model berita dilatih dari 22 ribu judul ekonomi tahun 2020 dan dapat F1 0,73 di data ujinya sendiri. Di judul berita Desember 2026 skornya jatuh ke 0,25, karena hampir semua judul ditebak netral, termasuk berita banjir dan korupsi.
- **Data tanpa label ternyata banyak membantu.** Dengan 680 label saja, TF-IDF biasa cuma dapat 0,58. Setelah dibantu 290 ribu judul tanpa label, skornya jadi 0,75.
- **Model akhirnya tetap ringan.** Sekitar 550 KB dan jalan di HP. Tebakannya bahkan setara dengan model guru yang jauh lebih besar.

## Data berita

Sumbernya [GDELT Article List](https://blog.gdeltproject.org/announcing-the-gdelt-article-list-rss-feed/), berkas menitan berisi artikel baru dari seluruh dunia dengan judul asli dan bahasanya. `tarik.py` menyimpan yang berbahasa Indonesia saja, sekitar 2.500 sampai 4.000 artikel per hari dari ratusan situs. GDELT [mengizinkan](https://gdeltproject.org/about) datanya dipakai dan disebar ulang dengan menyebut sumbernya.

API pencarian GDELT sempat dicoba dan ditinggalkan. Topik seperti "bbm swasta" dijawab kosong, padahal beritanya ada. API itu mencari di terjemahan Inggris atau cuma 72 jam ke belakang.

**Judul berita bukan pendapat masyarakat.** Yang dinilai adalah kabar yang ditulis media. Komentar YouTube lebih dekat ke pendapat orang. Fiturnya sudah ada, tapi butuh kunci API dan server (lihat di bawah).

## Cara kerjanya

1. Kata kunci dicari di judul dan ringkasan. Semua kata harus ada. Kutip dua untuk frasa, misalnya `"harga beras"`.
2. Istilah yang artinya sama ikut dicari, misalnya "mbg" dan "makan bergizi gratis". "BBM swasta" ikut mencari Shell, BP, dan Vivo, karena berita menulis nama mereknya. Padanan yang dipakai selalu ditulis di hasil.
3. Kalau beritanya kurang dari 20, pencarian diperluas ke seluruh arsip dan hasilnya bilang begitu. Kata kunci tidak pernah diganti diam-diam. Kalau tetap sepi, aplikasi menawarkan kata yang memang ada beritanya.
4. Judul yang sama persis dihitung sekali.
5. Aplikasi menyebut "mayoritas" hanya kalau porsinya lebih dari 50% dan selisihnya dengan peringkat kedua lebih besar dari ketidakpastian sampel (95%). Kalau tidak, hasilnya "paling banyak" atau "belum jelas". Di bawah 20 judul, aplikasi tidak menyimpulkan.

## Model berita

Label manual cuma 680 judul untuk latihan dan 260 untuk uji, jadi dilatih dua tahap:

1. **Guru:** vektor kata (word2vec) dari 290 ribu judul tanpa label, lalu regresi logistik dan SVM di atasnya.
2. **Murid:** regresi logistik TF-IDF yang meniru tebakan guru di 60 ribu judul. Murid ini yang jalan di browser.

| Model | Akurasi | F1 makro |
| --- | ---: | ---: |
| Selalu tebak netral | 51,5% | 0,227 |
| TF-IDF langsung dari 680 label | 63,5% | 0,578 |
| Guru | 75,0% | 0,729 |
| **Murid (dipakai)** | **76,5%** | **0,747** |

**Label berita dibuat oleh Claude, bukan manusia,** satu label per judul tanpa penilai kedua. Aturannya: negatif untuk kabar buruk (kejahatan, bencana, konflik, kerugian, kritik), positif untuk kabar baik (prestasi, bantuan, perbaikan, pertumbuhan), sisanya netral. Skor di atas artinya "seberapa cocok dengan label itu". Labelnya ada di `model/label/` dan masih perlu diperiksa manusia.

## Model komentar

Regresi logistik TF-IDF yang dilatih dari [SmSA](https://github.com/IndoNLP/indonlu).

| Model | F1 makro di data uji SmSA |
| --- | ---: |
| Selalu tebak kelas terbanyak | 0,196 |
| Naive Bayes | 0,614 |
| BiLSTM | 0,656 |
| **Regresi logistik (dipakai)** | **0,767** |
| SVM linear | 0,770 |

LSTM kalah dari model yang lebih sederhana di sini. Sebagai pembanding, [makalah IndoNLU](https://arxiv.org/abs/2009.05387) melaporkan F1 92,72 untuk IndoBERT Large di data yang sama, tapi model sebesar itu terlalu berat untuk browser.

Titik lemahnya komentar politik. Di 900 tweet Pilkada DKI 2017 akurasinya cuma 40,7%, karena 42% ditebak netral padahal datanya cuma punya label positif dan negatif. Angka untuk empat set lain ada di `model/hasil_komentar.json`.

## Keterbatasan

- Sekitar satu dari empat judul salah tebak, paling sering antara netral dan yang lain. Untuk topik dengan sedikit berita, baca juga contohnya.
- Ketidakpastian yang dihitung aplikasi cuma dari jumlah sampel, belum termasuk kesalahan model.
- GDELT tidak mencakup semua media Indonesia, dan sebagian situs lebih sering terambil daripada yang lain.
- Model berita dilatih dari judul Oktober sampai Desember 2026. Seperti versi pertamanya, model ini bisa menurun kalau topik beritanya berubah.

## Jalankan

Butuh Python 3.10 ke atas, tanpa pustaka tambahan.

```bash
python tarik.py      # pertama kali sekitar 8 menit untuk 30 hari, atau pakai --hari 7
python server.py
```

Buka http://localhost:8000. Jalankan `tarik.py` lagi kapan pun untuk mengambil berita terbaru.

### Taruh online

`.github/workflows/perbarui.yml` menarik berita dan menerbitkan halamannya ke GitHub Pages. Alurnya jalan otomatis tiap 6 jam, atau manual dari tab Actions. Hasilnya ada di https://agunggust.github.io/sentimen-topik/. Kalau repo ini di-fork, buka Settings > Pages dan pilih sumber "GitHub Actions" dulu. Selama Pages belum nyala, beritanya tetap ditarik tapi langkah terbitnya dilewati. Di repo publik, GitHub mematikan jadwal kalau 60 hari tidak ada aktivitas.

### Komentar YouTube (opsional)

Buat kunci YouTube Data API v3 di Google Cloud, lalu isi sebelum menjalankan server:

```bash
export YT_API_KEY="kunci-kamu"      # Windows PowerShell: $env:YT_API_KEY="kunci-kamu"
```

Fitur ini baru dites dengan data tiruan. GitHub Pages tidak bisa menyimpan kunci, jadi versi online-nya butuh server seperti Vercel (`api/youtube.py` dan `vercel.json` sudah disiapkan, belum dites). Jangan simpan kunci di repo, [kebijakan YouTube](https://developers.google.com/youtube/terms/developer-policies) melarangnya. Sebelum dibuka untuk umum, baca juga [kebijakan metrik turunannya](https://developers.google.com/youtube/terms/derived-metrics-policy), ada formulir persetujuan yang harus diisi pemilik proyek.

## Latih ulang

```bash
pip install -r model/requirements.txt

python tarik.py --hari 90 --ke dataset/gal        # sekitar 20 menit
python model/latih_berita.py

export DATA_DIR="$PWD/dataset"
git clone --depth 1 https://github.com/IndoNLP/indonlu "$DATA_DIR/indonlp/indonlu"
git clone --depth 1 https://github.com/rizalespe/Dataset-Sentimen-Analisis-Bahasa-Indonesia "$DATA_DIR/rizalespe/ds"
python model/latih.py && python model/latih_lstm.py
```

## Tes

```bash
node tests/paritas.mjs                  # hasil JavaScript sama dengan Python
node tests/sumber.mjs                   # pencarian dan aturan kesimpulan
python -m unittest discover -s tests    # pembersihan judul dan perantara YouTube
```

## Rujukan data

- **Berita:** [GDELT Project](https://www.gdeltproject.org/).
- **SmSA:** Purwarianti dan Crisdayanti (2019), lewat [IndoNLU](https://github.com/IndoNLP/indonlu), Wilie dkk. (2020). Lisensi menurut [SEACrowd](https://huggingface.co/datasets/SEACrowd/smsa): CC BY-SA 4.0.
- **Tweet dan komentar Instagram** (cuma untuk uji): [rizalespe/Dataset-Sentimen-Analisis-Bahasa-Indonesia](https://github.com/rizalespe/Dataset-Sentimen-Analisis-Bahasa-Indonesia).
