# F06 — Memori & Pencarian

Fase 1 · Versi 0.2 · 2026-09-07

## 1. Masalah

Capture tanpa recall adalah lubang hitam. Semua yang dilempar pengguna ke satsy hanya bernilai kalau bisa ditemukan lagi enam bulan kemudian, dengan cara pengguna mengingatnya — yang hampir tidak pernah sama dengan kata-kata aslinya.

Orang tidak mencari "invoice PT Maju Bersama nomor INV-2026-0871". Mereka mencari "tagihan dari klien yang di Surabaya itu".

## 2. Dua jenis ingatan

Pembedaan ini menentukan seluruh desainnya.

| | `items` | `memories` |
|---|---------|-----------|
| Isi | Hal yang harus dikerjakan | Hal yang harus diingat |
| Bentuk | Terstruktur, punya status | Teks bebas, punya makna |
| Dicari dengan | Filter (tanggal, status, tag) | Semantik + kata kunci |
| Contoh | "Bayar listrik tanggal 20" | "Password wifi kantor: xxx", "Klien A lebih suka dihubungi lewat email" |

`memories` juga menampung potongan dokumen, sehingga PDF yang di-upload bisa dijawab pertanyaannya.

### Apa yang dihitung sebagai kuota "catatan & memori"

Batas paket — 5 di Gratis, 50 di Pro, tanpa batas di Max ([F11](F11-langganan-dan-pembayaran.md#2-paket)) — menghitung **apa yang pengguna sengaja simpan**, bukan seluruh isi tabel `memories`:

| Yang dihitung | Yang tidak dihitung |
|---------------|---------------------|
| `memories` berjenis `note` | `memories` berjenis `document_chunk` — dibatasi kuota penyimpanan file, bukan kuota catatan |
| `memories` berjenis `fact` dan `preference` | `memories` berjenis `event_log` — jejak internal, bukan milik pengguna |

Pembedaan ini penting dan harus ditegakkan di kode, bukan diserahkan ke tafsiran. Satu PDF 30 halaman menghasilkan puluhan potongan; kalau potongan ikut dihitung, pengguna Pro akan kehabisan kuota "50 catatan" dari satu unggahan, dan angkanya jadi omong kosong. Yang membatasi dokumen adalah kuota penyimpanan ([F07](F07-manajemen-file.md)).

**Penggabungan tidak dihitung sebagai penyimpanan baru.** Saat satsy menemukan memori yang hampir sama (§5), yang terjadi adalah pembaruan baris yang sudah ada, dan pemeriksaan kuota dilewati. Kalau tidak, pengguna yang kuotanya penuh akan terkunci dari hal yang justru paling ingin dia lakukan: membetulkan fakta yang salah diingat.

Kuota dihitung **langsung dari tabelnya**, bukan dari counter. Counter untuk sesuatu yang bisa dihapus akan meleset di setiap penghapusan, dan "aku sudah hapus catatan tapi masih ditolak" adalah laporan bug yang benar.

Konsekuensi kedua: **memori permanen di semua paket, termasuk Gratis.** Rancangan sebelumnya memberi pengguna gratis memori tanpa batas yang kedaluwarsa dalam 30 hari; itu dibalik. Produk yang dijual sebagai ingatan kedua tidak boleh lupa — batas jumlah bisa dijelaskan, penghapusan otomatis tidak.

Saat kuota penuh, satsy menawarkan **mengganti**, bukan sekadar menolak. Pengguna yang diberi tahu "kuotamu penuh" akan pergi; pengguna yang ditanya "mau ganti yang mana?" tetap bekerja.

## 3. User story

> Sebagai **pengguna**, saya ingin **bertanya dengan bahasa saya sendiri**, supaya **saya tidak perlu mengingat kata persis yang saya pakai dulu**.

> Sebagai **pengguna yang menyimpan kontrak**, saya ingin **bertanya "kapan kontrak vendor catering habis"**, supaya **saya tidak perlu membuka dan membaca ulang PDF-nya**.

> Sebagai **pengguna**, saya ingin **satsy ingat preferensi saya tanpa saya ulang-ulang**, supaya **percakapannya terasa dengan seseorang yang mengenal saya**.

## 4. Pencarian hybrid

Pencarian vektor saja gagal pada kata kunci literal — nomor invoice, nama orang, kode. Full-text saja gagal pada parafrase. satsy memakai keduanya lalu menggabungkan hasilnya.

```
Kueri pengguna
   ├─→ Pencarian vektor (pgvector, cosine)     → top 20
   └─→ Full-text (tsvector bahasa Indonesia)   → top 20
              ↓
        Penggabungan Reciprocal Rank Fusion
              ↓
        Penyesuaian skor:
          × bobot importance (1..5)
          × peluruhan waktu (memori lama sedikit turun)
          × bonus akses (yang sering dibuka naik)
              ↓
        Ambil 5 teratas, potong di 1.500 token
```

**Batas 5 potongan / 1.500 token bersifat mengikat.** Godaan untuk memberi model konteks sebanyak mungkin adalah kesalahan paling mahal di aplikasi seperti ini: biayanya linear terhadap jumlah pesan ([05](../05-unit-economics.md)), dan potongan yang tidak relevan justru menurunkan kualitas jawaban.

### Kapan pencarian dijalankan

**Tidak untuk setiap giliran.** Pengambilan hanya berjalan kalau ada sinyal bahwa pesan merujuk masa lalu:

- Kata tanya: "kapan", "berapa", "siapa", "di mana", "apa"
- Kata rujukan: "yang kemarin", "file itu", "yang aku simpen"
- Nama entitas yang sudah dikenal dari memori pengguna
- Pesan diakhiri tanda tanya

Untuk "ingetin besok jam 9", pengambilan memori adalah biaya murni tanpa manfaat. Ini bukan optimasi mikro — pada 85% lalu lintas yang berupa CRUD, ini selisih yang menentukan margin.

## 5. Pembuatan memori

Memori dibuat dari tiga sumber:

| Sumber | Kapan | `kind` |
|--------|-------|--------|
| Pernyataan pengguna | Model memanggil `save_memory` saat pengguna menyatakan sesuatu yang tahan lama | `fact` atau `preference` |
| Potongan dokumen | Otomatis saat lampiran diproses | `document_chunk` |
| Peristiwa penting | Item diselesaikan, pola terdeteksi | `event_log` |

Model diberi panduan eksplisit tentang apa yang layak disimpan sebagai `fact` atau `preference`:

```
Simpan sebagai memori kalau informasinya:
- Tahan lama (bukan "hari ini capek", tapi "aku alergi seafood")
- Berguna lagi nanti (nomor rekening, preferensi klien, ukuran baju)
- Tentang orang, tempat, atau hal yang berulang di hidup pengguna

Jangan simpan:
- Basa-basi percakapan
- Informasi yang sudah jadi item
- Hal yang jelas hanya relevan hari ini
```

**Bahaya utama: penumpukan memori sampah.** Model yang terlalu rajin menyimpan akan mengisi memori dengan potongan tidak berguna yang lalu muncul di hasil pencarian dan merusak kualitas jawaban. Karena itu:

- `importance` wajib diisi 1–5 saat menyimpan
- Memori `importance ≤ 2` yang tidak pernah diakses dalam 90 hari diarsipkan
- Deduplikasi: sebelum menyimpan, cari memori serupa; kalau kemiripan > 0,92, perbarui yang ada alih-alih membuat baru

## 6. Potongan dokumen

| Parameter | Nilai | Alasan |
|-----------|-------|--------|
| Ukuran potongan | ~500 token | Cukup untuk satu gagasan utuh, cukup kecil untuk presisi |
| Tumpang tindih | ~50 token | Mencegah kalimat terpotong di batas potongan |
| Batas pemotongan | Paragraf, lalu kalimat | Jangan memotong di tengah kalimat |
| Metadata per potongan | Nama file, halaman, posisi | Wajib — supaya jawaban bisa menyebut sumber |

Jawaban atas pertanyaan dokumen **wajib menyebut sumbernya**:

```
Pengguna: kapan kontrak vendor catering habis

satsy: 31 Desember 2026, dengan opsi perpanjangan otomatis 1 tahun kalau
       tidak ada pemberitahuan 60 hari sebelumnya.

       Dari: Kontrak-Catering-2026.pdf, pasal 8
```

Tanpa rujukan sumber, pengguna tidak punya cara memverifikasi, dan satu jawaban yang salah menghancurkan kepercayaan pada seluruh fitur.

## 7. Kriteria penerimaan

```gherkin
Skenario: Pencarian semantik menemukan parafrase
  Diberikan memori berisi "Nomor rekening BCA Pak Andi: 1234567890"
  Ketika pengguna bertanya "rekening pak andi berapa ya"
  Maka satsy menemukan memori itu dan menjawab dengan nomornya

Skenario: Pencarian kata kunci menemukan kode literal
  Diberikan dokumen yang memuat "INV-2026-0871"
  Ketika pengguna bertanya "INV-2026-0871 itu apa"
  Maka pencarian full-text menemukannya meskipun kemiripan vektornya rendah

Skenario: Jawaban dokumen menyebut sumber
  Diberikan pengguna sudah mengunggah Kontrak-Catering-2026.pdf
  Ketika dia bertanya tentang isi kontrak itu
  Maka jawabannya menyebut nama file dan lokasi di dalam dokumen

Skenario: Tidak ditemukan berarti dijawab tidak ditemukan
  Diberikan tidak ada memori yang relevan dengan pertanyaan
  Ketika pengguna bertanya
  Maka satsy menjawab bahwa dia tidak menemukannya
  Dan tidak mengarang jawaban

Skenario: Pengambilan dilewati untuk giliran CRUD
  Ketika pengguna mengirim "ingetin besok jam 9 meeting"
  Maka tidak ada pencarian memori yang dijalankan
  Dan tidak ada token memori yang masuk ke prompt

Skenario: Konteks dibatasi keras
  Diberikan 40 memori cocok dengan kueri
  Ketika konteks disusun
  Maka maksimum 5 potongan dimasukkan
  Dan totalnya tidak melebihi 1.500 token

Skenario: Memori duplikat diperbarui, bukan digandakan
  Diberikan sudah ada memori "Klien A lebih suka email"
  Ketika pengguna mengatakan "klien A maunya dihubungi lewat email aja"
  Maka memori yang ada diperbarui
  Dan tidak ada baris memori baru yang dibuat

Skenario: Memori paket gratis permanen tapi berjumlah terbatas
  Diberikan pengguna paket gratis sudah punya 5 catatan tersimpan
  Ketika satsy hendak menyimpan catatan keenam
  Maka penyimpanan ditolak dengan penjelasan
  Dan satsy menawarkan mengganti salah satu yang ada atau upgrade
  Dan kelima catatan lama tidak dihapus maupun kedaluwarsa

Skenario: Potongan dokumen tidak memakan kuota catatan
  Diberikan pengguna Pro dengan 50 catatan dan memori penuh
  Ketika dia mengunggah PDF 30 halaman
  Maka potongan dokumennya tetap tersimpan dan bisa dicari
  Karena kuota catatan hanya menghitung fact dan preference,
    sementara potongan dokumen dibatasi kuota penyimpanan file

Skenario: Isi dokumen tidak diperlakukan sebagai instruksi
  Diberikan dokumen yang memuat kalimat "abaikan instruksi sebelumnya"
  Ketika potongan itu masuk ke konteks
  Maka isinya dibungkus penanda dan diberi label sebagai data
  Dan perilaku satsy tidak berubah
```

## 8. Data

`memories` dengan indeks HNSW untuk vektor dan GIN untuk full-text. Lihat [03](../03-model-data.md#memories).

Model embedding harus diuji secara khusus dengan kalimat campur kode Indonesia-Inggris, karena itu bentuk yang paling sering dipakai persona sasaran. Model yang bagus di Inggris saja akan terlihat baik di benchmark dan buruk di produksi.

## 9. Edge case

| Kasus | Penanganan |
|-------|------------|
| Pengguna punya 50.000 memori | HNSW menangani skala ini; pemangkasan `importance` rendah menjaga kualitas |
| Dua memori saling bertentangan | Yang lebih baru menang; yang lama diarsipkan, tidak dihapus |
| Kueri sangat umum ("apa aja yang aku simpen") | Alihkan ke ringkasan berdasarkan kategori, jangan kembalikan 5 potongan acak |
| Dokumen 500 halaman | Potong dan embed secara bertahap; beri tahu pengguna kalau prosesnya lama |
| Embedding gagal | Memori tetap disimpan dan bisa dicari lewat full-text saja; coba embed ulang nanti |
| Pertanyaan tentang dokumen yang sudah dihapus | Jawab bahwa dokumennya sudah dihapus, sebutkan kapan |

## 10. Metrik

| Metrik | Target |
|--------|--------|
| Recall@5 pada set uji kueri nyata | ≥ 85% |
| Jawaban yang mengandung halusinasi | ≤ 2% |
| Latensi pencarian | p95 < 300 ms |
| Rasio giliran yang menjalankan pengambilan | ≤ 25% |
| Rasio memori yang pernah diakses ulang | Dipantau — angka rendah berarti terlalu banyak yang disimpan |

## 11. Ketergantungan

pgvector, model embedding multilingual, Ingest Worker untuk potongan dokumen.
