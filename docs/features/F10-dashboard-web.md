# F10 — Dashboard Web

Fase 2 · Versi 0.1 · 2026-09-04

## 1. Masalah

Chat unggul untuk menangkap dan mengingatkan, dan buruk untuk meninjau. Melihat 40 tugas, membereskan yang menumpuk, atau mencari file di antara ratusan lampiran adalah pekerjaan yang menuntut layar lebar dan pandangan menyeluruh.

Sekaligus ada kewajiban: hak akses dan portabilitas data di [06](../06-privasi-keamanan-pdp.md#4-hak-subjek-data) menuntut jalur ekspor yang nyata.

Dashboard ada di fase 2 karena bukan tempat nilai produk berada. Membangunnya lebih dulu akan menghabiskan waktu terbesar proyek untuk bagian yang paling sedikit dipakai.

## 2. User story

> Sebagai **pengguna dengan banyak tugas menumpuk**, saya ingin **melihat semuanya sekaligus di layar besar**, supaya **saya bisa membereskannya dalam satu sesi**.

> Sebagai **pengguna**, saya ingin **mengunduh semua data saya**, supaya **saya tahu saya tidak terkunci di sini**.

## 3. Cakupan

**Termasuk:** masuk lewat Google, onboarding pengguna baru, daftar item dengan filter, pencarian, pengelolaan lampiran, pengaturan, riwayat langganan, ekspor data, hapus akun.

Seluruh web mendukung `id-ID` dan `en-US`. Landing, autentikasi, onboarding,
404, metadata, serta atribut `lang` mengikuti pilihan cookie atau bahasa browser;
dashboard setelah login mengikuti locale akun. Bahasa bisa diganti dari pemilih
ID/EN pada layar publik/onboarding atau dari Pengaturan, dan langsung berlaku
pada seluruh dashboard, agent, pengingat, dan pesan sistem tanpa membuat akun
atau preferensi terpisah. URL tidak diberi prefix locale agar migrasi tetap
ringan; konsekuensinya versi bahasa bukan halaman SEO yang berdiri sendiri.
Metadata route privat membaca locale akun di server agar judul tab benar sejak
HTML pertama. Daftar route tersebut dijaga oleh regression test: route baru
harus mendaftarkan judul Indonesia dan English sebelum test dapat lulus.

**Tidak termasuk:** antarmuka chat di web, pembuatan item massal, papan Kanban, kalender visual, kolaborasi.

Antarmuka chat di web sengaja dibuang. Nilai satsy adalah hidup di aplikasi yang sudah dibuka pengguna; menambahkan chat kedua di browser membelah pengalaman tanpa menambah apa pun.

## 4. Autentikasi

**Google OAuth, satu-satunya jalur masuk.** Tidak ada kata sandi di mana pun di sistem ini. Rinciannya di [F01](F01-onboarding-dan-kanal.md#41-pendaftaran-web); yang penting untuk dashboard:

```
satsy.id → [ Lanjutkan dengan Google ]
```

Sesi browser berumur 30 hari. Identitas dikunci ke `users.google_sub`, bukan alamat email.

Alasan tanpa kata sandi: satu kredensial lebih sedikit untuk dibocorkan, satu alur pemulihan lebih sedikit untuk dibangun.

Rancangan sebelumnya memakai kode enam digit yang dikirim lewat chat. Itu diganti karena web kini menjadi pintu masuk pendaftaran, bukan pelengkap chat — kode dari chat mensyaratkan akun yang sudah punya kanal aktif, dan pengguna baru belum punya.

## 5. Halaman

| Halaman | Isi |
|---------|-----|
| **Hari ini** | Agenda, jatuh tempo, tugas prioritas. Halaman pembuka. |
| **Item** | Semua item dengan filter jenis, status, tag, rentang tanggal. Aksi massal: selesai, hapus, ubah prioritas. |
| **Pencarian** | Pencarian hybrid yang sama dengan [F06](F06-memori-dan-pencarian.md), dengan tampilan hasil yang lebih kaya |
| **File** | Semua lampiran, bisa diurutkan berdasarkan ukuran dan tanggal, dengan pratinjau |
| **Pengaturan** | Persona, zona waktu, kanal tertaut |
| **Langganan** | Paket, riwayat pembayaran, pemakaian terhadap setiap batas paket: kuota harian pengingat dan tugas, kuota bulanan acara dan giliran AI, jumlah catatan dan kontak, penyimpanan terpakai ([F11](F11-langganan-dan-pembayaran.md#2-paket)) |
| **Keuangan** | Ringkasan, histori transaksi, filter kategori, budget, dan tagihan berulang ([F15](../superpowers/specs/2026-09-17-keuangan-personal-design.md)) |
| **Data & Privasi** | Ekspor, hapus akun, daftar subprosesor, riwayat persetujuan |

Halaman **Item** dengan aksi massal adalah alasan utama dashboard ini ada. Membereskan 40 tugas lewat chat adalah pekerjaan yang menyakitkan; lewat daftar dengan kotak centang, lima menit.

## 6. Ekspor data

| Format | Isi |
|--------|-----|
| JSON | Seluruh item, memori, preferensi, riwayat langganan, transaksi keuangan, budget, template tagihan, occurrence, dan provenance |
| ZIP | Semua lampiran, nama file asli dipulihkan |
| CSV | Item dan transaksi keuangan, untuk yang mau membuka di spreadsheet |

Ekspor dibuat secara asinkron dan tautan unduhnya dikirim ke chat. Tautan berumur 24 jam.

Ini harus otomatis sejak awal, bukan proses manual lewat email. Proses manual akan gagal begitu volumenya naik, dan kegagalannya adalah pelanggaran hukum ([06](../06-privasi-keamanan-pdp.md#4-hak-subjek-data)), bukan sekadar keluhan pelanggan.

## 7. Kriteria penerimaan

```gherkin
Skenario: Masuk dengan Google
  Diberikan pengguna yang sudah punya akun
  Ketika dia menekan "Lanjutkan dengan Google" dengan akun Google yang sama
  Maka dia masuk ke dashboard akunnya
  Dan tidak ada kredensial lain yang diminta

Skenario: Akun dikenali lewat google_sub, bukan email
  Diberikan pengguna mengganti alamat email di akun Google-nya
  Ketika dia masuk lagi
  Maka dia masuk ke akun satsy yang sama
  Dan users.email diperbarui mengikuti Google

Skenario: Sesi kedaluwarsa
  Diberikan sesi browser berumur lebih dari 30 hari
  Ketika pengguna membuka dashboard
  Maka dia diminta masuk ulang lewat Google

Skenario: Perubahan di dashboard langsung terlihat di chat
  Ketika pengguna menandai tugas selesai di dashboard
  Dan lalu bertanya di chat "tugas apa aja"
  Maka tugas itu tidak muncul lagi

Skenario: Bahasa dashboard mengikuti bahasa akun
  Diberikan locale pengguna en-US
  Ketika pengguna membuka dashboard atau mengganti halaman
  Maka navigasi, form, dialog, toast, error, tanggal, angka, dan judul tab memakai English
  Ketika bahasa diganti ke Bahasa Indonesia dari Pengaturan
  Maka perubahan tersimpan ke akun dan seluruh dashboard langsung memakai Indonesia

Skenario: Ekspor lengkap dan bisa diunduh
  Ketika pengguna meminta ekspor data
  Maka berkas JSON dan ZIP lampiran dibuat
  Dan tautan unduh dikirim ke chat
  Dan permintaan tercatat di audit_log

Skenario: Hapus akun memerlukan konfirmasi dua langkah
  Ketika pengguna meminta hapus akun
  Maka konfirmasi diminta di dashboard dan sekali lagi di chat
  Dan setelah keduanya, akun serta seluruh data aplikasi dihapus langsung
  Dan seluruh objek S3 milik akun ikut dihapus

```

## 8. Teknis

Next.js App Router sebagai klien REST API ([02 §3.5](../02-arsitektur-teknis.md#35-rest-api)).
Tidak ada koneksi database dari sisi web: Server Components memanggil API untuk
daftar, Server Actions memanggil API untuk mutasi sambil meneruskan sesi pengguna.

Konsekuensi yang harus diterima: setiap render daftar menambah satu lompatan
jaringan dibanding query langsung. Itu ditukar dengan aturan bisnis yang hanya
hidup di satu tempat — kuota, kepemilikan item, dan audit trail berlaku sama
entah aksinya datang dari chat, worker, atau dashboard.

Endpoint webhook payment gateway tinggal di REST API, bukan di sini
([F11](F11-langganan-dan-pembayaran.md)) — verifikasi tanda tangan dan penulisan
langganan berada di sisi yang sama dengan aturan langganannya.

Tidak ada state berumur panjang di sisi web, jadi bisa serverless.

Tabel tambahan:

Tidak ada tabel kode masuk. Sesi disimpan sebagai cookie bertanda tangan; identitas ada di `users.google_sub` ([F01](F01-onboarding-dan-kanal.md#6-data)).

Tabel `web_login_codes` dari rancangan sebelumnya dihapus.

## 9. Edge case

| Kasus | Penanganan |
|-------|------------|
| Pengguna punya 5.000 item | Paginasi dan virtualisasi; jangan muat semuanya |
| Ekspor sangat besar (15 GB lampiran) | Proses latar dengan pemberitahuan progres di chat |
| Beberapa tab terbuka bersamaan | Perubahan terakhir menang; segarkan daftar setelah mutasi |
| Sesi kedaluwarsa saat mengedit | Simpan perubahan di sisi klien, minta masuk ulang lewat Google, lanjutkan |
| Pengguna kehilangan akses akun Google | Pemulihan manual lewat verifikasi kanal aktif; lihat [F01](F01-onboarding-dan-kanal.md#49-pemulihan-akun) |
| Pengguna gratis membuka dashboard | Diizinkan penuh — dashboard bukan fitur berbayar, ekspor adalah hak |

## 10. Metrik

| Metrik | Target |
|--------|--------|
| Pengguna Pro dan Max yang pernah membuka dashboard | ≥ 40% |
| Frekuensi pemakaian | Rendah dan itu wajar — chat harus mendominasi |
| Aksi massal per sesi dashboard | ≥ 5 — menandakan halaman Item benar-benar berguna |
| Permintaan ekspor yang berhasil | 100% |

## 11. Ketergantungan

Seluruh fitur fase 1, REST API ([02 §3.5](../02-arsitektur-teknis.md#35-rest-api)), payment gateway untuk webhook.
