# F07 — Manajemen File

Pengguna mengirim foto atau dokumen, lalu dapat meminta file aslinya kembali lewat chat atau mengunduhnya dari dashboard.

- Unggahan muncul di Manajemen File. Ekstraksi dokumen menjadi indeks pencarian, tidak tampil sebagai Catatan terpisah.
- Catatan terpisah hanya dibuat jika pengguna memintanya.
- Pencarian file memeriksa nama dan hasil ekstraksi, selalu dibatasi ke akun pemilik.
- Jika beberapa file cocok, Satsy meminta pengguna memilih.
- Telegram mengirim file asli sebagai lampiran dokumen, termasuk gambar agar kualitasnya utuh. Jalur lain dapat menggunakan tautan unduh bertanda tangan yang berlaku lima menit.
- Isi dokumen adalah data, bukan instruksi untuk AI.

## Penyimpanan

| Paket | Kuota | Perilaku |
|-------|-------|----------|
| Gratis | — | File tidak diterima sama sekali. Lampiran ditolak dengan penjelasan dan tawaran upgrade; tidak ada objek yang ditulis, tidak ada ekstraksi, tidak ada embedding |
| Trial · Pro | 15 GB | Penuh |
| Max | 35 GB | Penuh, plus PDF tools ([F14](F14-pdf-tools.md)) saat tersedia |

Perubahan dari rancangan sebelumnya: **paket gratis dulu tetap membaca dan mengindeks isi file tanpa menyimpan aslinya; sekarang tidak menerima file sama sekali.** Membaca isi adalah bagian yang mahal, bukan menyimpannya — ekstraksi, embedding, dan giliran AI multimodal terjadi lebih dulu, dan menahan hanya objek S3-nya menghemat komponen yang paling murah. Setengah fitur juga lebih sulit dijelaskan daripada tidak ada fitur: "filenya bisa dibaca tapi tidak bisa diambil lagi" adalah kalimat yang membuat orang mengira produknya rusak.

Penolakan harus terjadi **sebelum unduhan media dari kanal**, bukan sesudah. Mengunduh lampiran dari Telegram lalu membuangnya berarti sudah membayar bandwidth dan waktu worker untuk pekerjaan yang dibatalkan.

Batas unggahan per file mengikuti F02 (20 MB untuk dokumen). Penyimpanan memakai object storage privat dengan deduplikasi hash per pengguna. Hapus akun membersihkan objek file akun tersebut.

Saat kuota penyimpanan penuh — termasuk setelah turun dari Max ke Pro dengan pemakaian di atas 15 GB — file lama **tetap bisa diunduh**; yang berhenti adalah unggahan baru. Penolakannya terjadi sebelum isinya dibaca, jadi kuota baca file tidak ikut terpotong untuk file yang memang tidak akan disimpan.

Balasannya sekarang mengarahkan pengguna ke daftar file di dashboard, diurutkan menurut ukuran. Menyebutkan nama file terbesar langsung di chat akan lebih menolong dan **belum dibangun** — sampai itu ada, dashboard adalah tempat keputusan "hapus yang mana" bisa diambil.

## Migrasi dari fitur lama

Fitur Brankas telah dihapus. Migrasi `RemoveDocumentVault1758800000000` mendekripsi isi lama menjadi memori biasa dan menghapus kolom penanda serta enkripsi khusus. File lama muncul dalam Manajemen File tanpa mengubah objek aslinya. Data yang sebelumnya dikecualikan dari pencarian mengikuti aturan catatan/file biasa setelah migrasi.

Hentikan API/gateway/worker versi lama, cadangkan database, lalu jalankan `npm run db:migrate` di `projects/api` dalam transaksi dengan `VAULT_ENCRYPTION_KEY` lama tetap tersedia bila ada data terenkripsi. Migrasi akan gagal dan rollback bila kunci tidak dapat membuka data; tidak menghapus data secara diam-diam. Sesudah berhasil, kunci tersebut tidak diperlukan oleh aplikasi. Jalankan layanan dengan versi baru. Rollback konversi data memerlukan backup sebelum migrasi.

Migrasi historis tetap disimpan agar instalasi lama maupun database baru melewati urutan skema yang sama. Audit historis tetap dipertahankan.

## Validasi

- Unggah PDF/foto → muncul di File, tidak di Catatan.
- Minta file → lampiran Telegram atau URL unduh asli sesuai kanal.
- File akun lain/terhapus/tidak disimpan → tidak dapat diunduh.
- Tidak ada menu, endpoint, tool AI, atau deteksi otomatis fitur lama.
