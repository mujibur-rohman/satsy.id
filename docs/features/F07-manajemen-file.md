# F07 — Manajemen File

Pengguna mengirim foto atau dokumen, lalu dapat meminta file aslinya kembali lewat chat atau mengunduhnya dari dashboard.

- Unggahan muncul di Manajemen File. Ekstraksi dokumen menjadi indeks pencarian, tidak tampil sebagai Catatan terpisah.
- Catatan terpisah hanya dibuat jika pengguna memintanya.
- Pencarian file memeriksa nama dan hasil ekstraksi, selalu dibatasi ke akun pemilik.
- Jika beberapa file cocok, Satsy meminta pengguna memilih.
- Telegram mengirim file asli sebagai lampiran dokumen, termasuk gambar agar kualitasnya utuh. Jalur lain dapat menggunakan tautan unduh bertanda tangan yang berlaku lima menit.
- Isi dokumen adalah data, bukan instruksi untuk AI.

## Penyimpanan

Pro dan trial mendapat kuota 15 GB. Paket gratis membaca dan mengindeks isi, tetapi tidak menyimpan file aslinya untuk diunduh kembali. Batas unggahan mengikuti F02 (20 MB untuk dokumen). Penyimpanan memakai object storage privat dengan deduplikasi hash per pengguna. Hapus akun membersihkan objek file akun tersebut.

## Migrasi dari fitur lama

Fitur Brankas telah dihapus. Migrasi `RemoveDocumentVault1758800000000` mendekripsi isi lama menjadi memori biasa dan menghapus kolom penanda serta enkripsi khusus. File lama muncul dalam Manajemen File tanpa mengubah objek aslinya. Data yang sebelumnya dikecualikan dari pencarian mengikuti aturan catatan/file biasa setelah migrasi.

Hentikan API/gateway/worker versi lama, cadangkan database, lalu jalankan `npm run db:migrate` di `projects/api` dalam transaksi dengan `VAULT_ENCRYPTION_KEY` lama tetap tersedia bila ada data terenkripsi. Migrasi akan gagal dan rollback bila kunci tidak dapat membuka data; tidak menghapus data secara diam-diam. Sesudah berhasil, kunci tersebut tidak diperlukan oleh aplikasi. Jalankan layanan dengan versi baru. Rollback konversi data memerlukan backup sebelum migrasi.

Migrasi historis tetap disimpan agar instalasi lama maupun database baru melewati urutan skema yang sama. Audit historis tetap dipertahankan.

## Validasi

- Unggah PDF/foto → muncul di File, tidak di Catatan.
- Minta file → lampiran Telegram atau URL unduh asli sesuai kanal.
- File akun lain/terhapus/tidak disimpan → tidak dapat diunduh.
- Tidak ada menu, endpoint, tool AI, atau deteksi otomatis fitur lama.
