# F11 — Langganan & Pembayaran

Fase 1 · Versi 0.3 · 2026-09-16

## 1. Masalah

Kemauan membayar harus diuji sedini mungkin. Menunda monetisasi sampai "produknya matang" berarti membangun berbulan-bulan tanpa tahu apakah ada yang mau membayarnya.

Pada saat yang sama, pembayaran adalah tempat friksi paling mahal: setiap langkah tambahan antara "mau bayar" dan "sudah bayar" menghapus sebagian pengguna yang sudah yakin.

## 2. Paket

Empat tingkat, tanpa trial. Satu-satunya batas yang dihitung adalah **energy**; sisanya kemampuan dan ruang simpan.

| | **Gratis** | **Small** | **Pro** | **Max** |
|---|---|---|---|---|
| Harga | Rp0 | **Rp15.000/bln** · Rp150.000/thn | **Rp29.000/bln** · Rp249.000/thn | **Rp49.000/bln** · Rp419.000/thn |
| Energy | 20/bulan | 100/bulan | 300/bulan | 1.000/bulan |
| Penyimpanan file | 50 MB | 5 GB | 15 GB | 35 GB |
| Kanal | Telegram | Telegram + WhatsApp | Telegram + WhatsApp | Telegram + WhatsApp |
| Sinkron Google Calendar | ✓ | ✓ | ✓ | ✓ |
| Diundang ke grup | — | — | — | Telegram segera; WhatsApp menunggu pengujian |
| Pengingat, tugas, acara, catatan | tanpa batas | tanpa batas | tanpa batas | tanpa batas |

Small tahunan hemat Rp30.000 (sekitar 17%) dibanding 12 pembayaran bulanan.

| Paket khusus | Harga | Isi |
|--------------|-------|-----|
| **Promo peluncuran** | Rp149.000/tahun | Pro tahunan untuk 500 pengguna pertama, harga terkunci selamanya |

Paket **Bareng** (Rp79.000/bln untuk 3 pengguna) **ditunda ke fase berikutnya**. Kemampuan grup yang dulu jadi alasan utamanya sekarang ada di Max. Analisis dan rancangannya tetap disimpan di [F13](F13-grup-dan-paket-bareng.md).

### Energy

**1 energy = 1 pekerjaan AI yang diminta pengguna.** Pesan yang dijawab, voice note yang didengar lalu dijawab, file yang dibaca lalu dijawab — masing-masing 1, bukan 2. Burst pesan yang digabung jadi satu jawaban ([F02 §11](F02-smart-capture.md)) juga 1.

Tidak memakai energy: pengingat yang berbunyi, tombol selesai/tunda di chat, tautan yang dibuka pratinjaunya, file yang gagal dibaca, dan semua yang dikerjakan di dashboard (membuat item, unggah file, sinkron kalender).

| Aturan | Nilai |
|--------|-------|
| Siklus | Satu bulan, dihitung dari tanggal periode paket dimulai (`users.energy_anchor_at`), di zona waktu pengguna. Di paket Gratis tanggal itu adalah tanggal mendaftar. Tanggal yang tidak ada di bulan pendek turun ke hari terakhir bulan itu: anchor tanggal 31 terisi 28 Februari, lalu kembali ke 31 di Maret. Sisa tidak dibawa ke siklus berikutnya |
| Membayar | Periode berbayar baru memulai siklus energy baru seketika — bayar, energy penuh lagi. Perpanjangan lebih awal memakai tanggal berakhirnya periode berjalan sebagai awal siklus baru, jadi tidak ada dua jatah sekaligus. Paket tahunan tetap terisi tiap bulan di tanggal yang sama |
| Saat habis | **Semua paket berhenti sama**: pesan tetap disimpan, satsy membalas bahwa energy habis dan kapan terisi lagi. Tidak ada fallback ke model hemat. Pengingat tetap jalan |
| Voice note/file saat energy habis | Ditolak sebelum diunduh, dengan balasan yang sama |
| Peringatan | Sekali saat sisa menyentuh 10% jatah (2 · 30 · 100), sekali lagi saat energy terakhir terpakai |
| Naik paket di tengah periode | Pro → Max tidak menggeser tanggal berakhir ([§8](#8-edge-case)), jadi siklus energinya juga tidak bergeser: yang berubah hanya jatahnya, dan sisa = 1.000 − yang sudah terpakai di siklus itu |
| Beli energy | Rp100 per energy, minimum 100 energy (Rp10.000). Saldo ditambahkan setelah pembayaran terverifikasi, berlaku sampai isi ulang berikutnya dan tidak dibawa ke siklus baru |
| Turun ke Gratis | Tanggal siklus tetap berjalan seperti sebelumnya; yang turun hanya jatahnya, jadi 20 |
| Routing model | Gratis tetap memakai routing hemat ([05 §6](../05-unit-economics.md#6-biaya-pengguna-gratis)); energy menyamakan hitungan, bukan biaya melayaninya |

**Grup hanya di Max.** Grup adalah tempat biaya AI paling sulit diramalkan. Implementasi awal Telegram dan WhatsApp sudah ada di kode, tetapi belum dirilis; di halaman harga tertulis "segera". Rancangan dan aturan anggota non-Max ada di [F13a](F13a-grup-max.md).

> **Belum diverifikasi: energy terhadap biaya.** Jatah kini Pro 300 dan Max 1.000 energy; voice note dan file ikut dihitung dalam 1 energy. Hitung ulang [05](../05-unit-economics.md) dengan pola penggunaan nyata.

### Turun ke Gratis dan file

Gratis juga menyimpan file, jadi turun paket tidak lagi menghapus semuanya. Kalau total file masih ≤ 50 MB, tidak terjadi apa-apa. Kalau lebih, `users.storage_purge_at` diisi 7 hari ke depan dan pengguna diberi tahu; di tanggal itu file **paling lama** dihapus permanen sampai sisanya muat. Menghapus file sampai di bawah 50 MB atau berlangganan lagi sebelum tanggal itu membatalkan penghapusan.

## 3. Alur pembayaran

Seluruh alur dimulai dan berakhir di chat. Dashboard adalah alternatif, bukan keharusan.

```
Pengguna: upgrade

satsy: Dua pilihan.

       Pro — Rp29.000/bulan
       • WhatsApp, bukan cuma Telegram
       • Pengingat tanpa batas, 15 tugas/hari
       • 50 catatan — sekarang kamu cuma punya 5
       • Voice note, file 15 GB, sinkron Google Calendar

       Max — Rp49.000/bulan
       • Semuanya tanpa batas
       • File 35 GB
       • satsy di grup Telegram (segera); WhatsApp setelah pengujian

       [ Pro ]  [ Max ]

[Pengguna memilih Pro]

satsy: Bulanan Rp29.000, atau Rp249.000/tahun (hemat 28%).
       [ Bulanan ]  [ Tahunan ]

[Pengguna memilih Bulanan]

satsy: [gambar QRIS]

       Scan pakai aplikasi bank atau e-wallet apa aja.
       Rp29.000. Berlaku 15 menit.

[Webhook pembayaran masuk]

satsy: Beres. Pro kamu aktif sampai 4 Oktober.

       Sekarang mau langsung hubungkan WhatsApp?
       [ Ya ]  [ Nanti ]
```

Poin desain:
- **QRIS sebagai default.** Kanal QRIS Tripay mengenakan Rp750 + 0,7% — sekitar Rp953 dari Rp29.000 dan Rp1.093 dari Rp49.000. Tetap lebih masuk akal untuk paket bulanan daripada Virtual Account dengan biaya tetap sekitar Rp4.250.
- **Dua pilihan, bukan tiga.** Paket gratis tidak ikut ditampilkan di layar upgrade — pengguna sudah memakainya. Menampilkannya hanya menambah kolom yang harus dibaca sebelum memutuskan.
- **Manfaat dinyatakan dengan energy yang sedang pengguna rasakan** ("energy kamu tinggal 2"), bukan daftar fitur generik. Angkanya diambil dari energy pengguna itu sendiri, bukan ditulis tetap.
- **Max dinyatakan lewat yang Pro tidak punya**: energy tiga kali lipat, penyimpanan lebih besar, dan grup. Sisanya sama.
- **Aktivasi langsung mengalir ke langkah berikutnya** — penautan WhatsApp adalah momen nilai berikutnya, bukan ucapan terima kasih.

## 4. Perpanjangan dan kegagalan

Berlangganan berulang lewat QRIS di Indonesia tidak semulus kartu kredit. Rancangannya:

Periode berlangganan berakhir tanpa penagihan otomatis.

| Waktu | Tindakan |
|-------|----------|
| H-3 sebelum berakhir | Pengingat di chat dengan tautan bayar |
| H-0 | Pengingat kedua |
| H+1 sampai H+3 | Masa tenggang. Layanan penuh tetap jalan. |
| H+4 | Turun ke paket gratis. Kalau file lebih dari 50 MB, countdown 7 hari dimulai dan peringatan dikirim. |
| H+10 | Peringatan terakhir bahwa file paling lama akan dihapus dalam satu hari |
| H+11 | File paling lama dihapus sampai sisanya ≤ 50 MB; histori dan metadata tetap ada |

**Data terstruktur tidak dihapus karena tidak membayar.** Item, catatan,
pesan, transkrip, dan histori tetap tersedia dan tetap bisa dipakai, karena
tidak ada paket yang membatasi jumlahnya. Yang turun hanya energy (jadi 20 per
bulan) dan ruang simpan (jadi 50 MB). File di atas 50 MB mengikuti countdown di
atas: yang paling lama dihapus sampai sisanya muat, dan entri histori-nya
ditampilkan sebagai file yang sudah tidak tersedia.

Satu pengecualian yang harus dinyatakan jujur: **WhatsApp mati saat turun ke Gratis.** Ini bukan pilihan produk melainkan biaya nyata — nomor pool dan lisensi WAHA dibayar per pengguna aktif ([05 §4](../05-unit-economics.md#4-biaya-lain-per-pengguna-pro-per-bulan)). Pengguna WhatsApp-saja diperingatkan sejak H-3, dengan tawaran menautkan Telegram supaya akunnya tidak kehilangan seluruh kanal sekaligus ([F01](F01-onboarding-dan-kanal.md#8-edge-case)).

## 5. Kriteria penerimaan

```gherkin
Skenario: Upgrade selesai di dalam chat
  Diberikan pengguna paket gratis mengetik "upgrade"
  Ketika dia memilih paket dan membayar lewat QRIS
  Maka plan berubah menjadi pro dalam waktu kurang dari 30 detik setelah webhook diterima
  Dan seluruh alur terjadi di dalam chat tanpa membuka browser

Skenario: Langganan berakhir tanpa pembayaran turun ke gratis
  Diberikan pengguna Pro melewati masa tenggang tanpa membayar
  Ketika langganan dievaluasi
  Maka plan berubah menjadi gratis
  Dan kanal WhatsApp dinonaktifkan
  Dan tidak ada data terstruktur yang dihapus

Skenario: Webhook ganda tidak menagih dua kali
  Diberikan payment gateway mengirim webhook yang sama dua kali
  Ketika keduanya diproses
  Maka hanya satu baris payment yang tercatat
  Dan gateway_order_id yang unik mencegah duplikasi

Skenario: Pembayaran kedaluwarsa
  Diberikan QRIS dibuat 16 menit lalu dan belum dibayar
  Ketika pengguna mencoba membayar
  Maka pembayaran ditolak
  Dan satsy menawarkan membuat kode baru dengan satu ketukan

Skenario: Harga promo terkunci selamanya
  Diberikan pengguna berlangganan dengan promo Rp149.000/tahun
  Ketika harga daftar naik menjadi Rp299.000
  Maka perpanjangan pengguna itu tetap Rp149.000
  Karena price_idr tersimpan di baris subscriptions

Skenario: Masa tenggang menjaga layanan
  Diberikan langganan berakhir kemarin dan belum diperpanjang
  Ketika pengguna mengirim pesan
  Maka layanan Pro tetap berjalan penuh
  Dan satsy mengingatkan sekali, tidak setiap pesan

Skenario: Penurunan paket mempertahankan data terstruktur
  Diberikan pengguna Pro dengan 40 catatan turun ke paket gratis
  Ketika penurunan diterapkan
  Maka keempat puluh catatan tetap ada, bisa dicari, dan catatan baru tetap bisa dibuat

Skenario: File di atas 50 MB dihapus tujuh hari setelah efektif turun ke Gratis
  Diberikan pengguna Pro memiliki file tersimpan 2 GB
  Ketika paketnya efektif berubah menjadi Gratis setelah masa tenggang pembayaran
  Maka tanggal penghapusan file ditetapkan tujuh hari kemudian
  Dan peringatan dikirim saat countdown dimulai dan satu hari sebelum penghapusan
  Dan file tetap dapat diunduh selama countdown
  Dan menghapus file sampai di bawah 50 MB atau upgrade sebelum tenggat membatalkan penghapusan
  Dan setelah tenggat file paling lama dihapus permanen sampai sisanya ≤ 50 MB
  Dan histori lampiran yang terhapus tetap ada tanpa tautan unduh

Skenario: Turun ke Gratis dengan file yang sudah muat
  Diberikan pengguna Max dengan file tersimpan 12 MB
  Ketika paketnya efektif berubah menjadi Gratis
  Maka tidak ada tanggal penghapusan dan tidak ada file yang dihapus

Skenario: Satu voice note memakai satu energy
  Diberikan pengguna mengirim voice note
  Ketika satsy mendengarnya lalu membalas
  Maka energy berkurang tepat 1

Skenario: Energy habis menghentikan semua paket
  Diberikan pengguna Pro sudah memakai 300 energy bulan ini
  Ketika dia mengirim pesan berikutnya
  Maka pesannya tetap tersimpan di riwayat percakapan
  Dan satsy membalas bahwa energy habis dan kapan terisi lagi, tanpa memanggil model
  Dan tidak ada energy yang berkurang untuk penolakan itu
  Dan pengingat yang sudah dijadwalkan tetap berbunyi

Skenario: Energy habis diberitahukan lengkap sekali sehari
  Diberikan energy pengguna habis dan dia sudah mendapat penolakan lengkap hari ini
  Ketika dia mengirim pesan, voice note, atau file lagi di hari yang sama
  Maka satsy membalas satu baris: pesan tersimpan, energy masih habis, dan tanggal isi ulang
  Dan esok harinya pesan pertama kembali mendapat penolakan lengkap
  Dan keputusannya tercatat di hub sebagai SAT-Q15

Skenario: Energy habis menolak voice note sebelum diunduh
  Diberikan energy pengguna habis
  Ketika dia mengirim voice note
  Maka file tidak diunduh dan tidak ditranskripsi
  Dan satsy menjelaskan bahwa energy habis

Skenario: Energy hampir habis diberitahukan sekali
  Diberikan pengguna gratis sudah memakai 17 energy
  Ketika dia mengirim pesan dan sisanya menjadi 2
  Maka balasan menyertakan pemberitahuan energy hampir habis
  Dan pesan berikutnya tidak mengulanginya

Skenario: Energy terisi sebulan setelah siklusnya mulai, bukan tanggal 1
  Diberikan pengguna gratis mendaftar tanggal 20 dan menghabiskan energy tanggal 25
  Ketika dia mengirim pesan pada tanggal 20 bulan berikutnya di zona waktunya
  Maka pesan itu dibalas dengan jatah 20 energy yang baru
  Dan pada tanggal 1 di antara keduanya energinya masih habis

Skenario: Membayar mengisi energy seketika
  Diberikan pengguna gratis kehabisan energy
  Ketika dia membayar paket Pro
  Maka siklus energinya dimulai hari itu juga
  Dan sisanya menjadi 500

Skenario: Dashboard tidak memakai energy
  Diberikan pengguna gratis dengan energy habis
  Ketika dia membuat pengingat atau mengunggah file dari dashboard
  Maka itemnya tetap dibuat dan energy tidak berubah

Skenario: Pengguna gratis mengirim file yang tidak tersedia di paketnya
  Diberikan pengguna paket gratis mengirim PDF 2 MB
  Ketika lampiran itu diterima
  Maka satsy menolak sebelum file diunduh
  Dan energy tidak berkurang

Skenario: Max bisa mengaktifkan grup Telegram, Pro tidak
  Diberikan admin paket Pro menambahkan satsy ke grup Telegram
  Ketika admin mencoba mengaktifkan grup
  Maka satsy menjelaskan bahwa aktivasi grup memerlukan Max
  Dan satsy keluar jika tidak ada aktivasi sah dalam 10 menit
  Dan admin paket Max yang mengaktifkan grup tetap dilayani
```

> **Belum dirilis: dukungan grup.** Skenario terakhir sudah diimplementasikan untuk Telegram dan WhatsApp di kode, tetapi masih menunggu verifikasi privacy mode Telegram dan uji langsung kedua kanal. Sampai gerbang rilis [F13a](F13a-grup-max.md) selesai, **"satsy bisa masuk grup" tidak boleh dipakai untuk menjual Max sebagai fitur tersedia**; barisnya di tabel paket ditandai "segera".

## 6. Data

`subscriptions`, `payments`, `energy_usage`, `users.plan`, `users.plan_expires_at`, `users.storage_purge_at`. Lihat [03](../03-model-data.md#subscriptions--payments).

`price_idr` disimpan di baris langganan, bukan diambil dari tabel harga saat perpanjangan. Ini yang membuat janji "harga terkunci selamanya" benar-benar bisa dipenuhi.

## 7. Penegakan energy

Energy terpakai dicatat di `energy_usage` (satu baris per pengguna per siklus, dengan kunci tanggal awal siklus), bukan dihitung ulang dari `messages`. Sisanya tidak pernah disimpan: selalu jatah paket saat ini dikurangi `spent`.

Awal siklus dihitung, bukan dijadwalkan: tanggal anchor terakhir yang jatuh pada atau sebelum hari ini. Tidak ada job yang perlu berjalan tengah malam, dan baris siklus baru muncul sendiri saat energy pertama dipakai di siklus itu.

Energy dikurangi **di transaksi yang sama dengan balasan yang disimpan**, dengan baris `users` dikunci. Balasan yang gagal dan di-rollback tidak memakai energy, dan dua pesan bersamaan tidak bisa menghabiskan energy terakhir yang sama dua kali.

Voice note dan file dibaca oleh ingest worker **sebelum** balasannya ada. Karena itu ingest hanya memeriksa masih ada energy atau tidak (tanpa mengurangi), dan menolak file sebelum diunduh kalau habis. Yang mengurangi tetap giliran yang menjawab — itulah yang membuat "didengar lalu dijawab" bernilai 1.

Penyimpanan file adalah stok, dihitung langsung dari `attachments` (satu objek per `sha256`), bukan counter.

Prompt hanya memuat jatah energy paket, bukan sisanya: sisa bergerak setiap giliran dan akan menghapus cache prefix ([04 §3](../04-desain-ai-agent.md#susunan-yang-benar)). Sisa energy ditampilkan di dashboard dan ditambahkan ke balasan saat hampir habis.

## 8. Edge case

| Kasus | Penanganan |
|-------|------------|
| Pengguna bayar dua kali karena tidak sabar | Deteksi, perpanjang periode alih-alih menagih ganda, beri tahu |
| Webhook tidak pernah datang padahal dana terpotong | Rekonsiliasi harian dengan gateway; sediakan perintah `/cekbayar` |
| Pengguna minta refund | Prosedur manual di fase 1; catat di `audit_log` |
| Langganan aktif tapi akun dihapus | Batalkan langganan berulang, catat, proses refund pro rata secara manual |
| Pembayaran berhasil saat pengguna sudah Pro | Perpanjang periode, jangan buat langganan kedua |
| Perubahan harga daftar | Hanya berlaku untuk langganan baru |
| Pengguna Pro naik ke Max di tengah periode | **Masa aktif tetap, bayar selisih untuk sisa harinya.** Nominal = (harga daftar Max − `price_idr` terkunci Pro) × sisa waktu ÷ panjang satu periode, dibulatkan ke atas ke ribuan, minimal Rp1.000. Hanya untuk panjang periode yang sama (bulanan → bulanan, tahunan → tahunan); pindah panjang periode tetap pembelian baru yang dimulai saat bayar. Kode bayar upgrade kedaluwarsa paling lambat saat Pro berakhir. Perpanjangan berikutnya memakai harga daftar Max |
| Pengguna membatalkan langganan | Tidak ada refund. Paket tetap aktif sampai `plan_expires_at`, lalu turun ke Gratis **tanpa** masa tenggang 3 hari. Bisa dilanjutkan sebelum tanggal itu; membayar perpanjangan juga membatalkan pembatalannya |
| Pengguna Max turun ke Pro | Berlaku di akhir periode berjalan, bukan seketika. Tidak ada refund pro rata di fase 1; nyatakan ini sebelum pembayaran, bukan sesudah |
| Pengguna Max turun ke Pro dengan file 30 GB | File tetap ada dan bisa diunduh; unggahan baru ditolak sampai di bawah 15 GB. Beri tahu di muka, dengan daftar file terbesar |
| Pengguna Max keluar dari Max sementara satsy masih di beberapa grup | satsy pamit dari grup dengan penjelasan, item grup tetap ada di akun pemilik |
| Zona waktu pengguna berubah di tengah bulan | Energy bulan berjalan dihitung ulang dari baris bulan di zona waktu baru; di sekitar pergantian bulan ini bisa berarti terisi sehari lebih cepat atau lambat |

**Proporsi harga saat naik paket — sudah diputuskan.** Dulu pengguna Pro yang naik ke Max di hari ke-3 kehilangan 27 hari yang sudah dibayar, sehingga orang yang menghitung menunggu periodenya habis. Sekarang selisihnya dihitung dari `price_idr` terkunci milik pengguna (bukan harga daftar Pro), untuk sisa harinya saja, dan tanggal berakhirnya tidak bergeser. Contoh: Pro bulanan Rp29.000 dengan sisa 15 dari 30 hari → (Rp49.000 − Rp29.000) × 15/30 = Rp10.000. Naik paket boleh ditawarkan kapan pun.

## 9. Metrik

| Metrik | Target |
|--------|--------|
| Konversi gratis → berbayar | ≥ 8% |
| Penyelesaian alur bayar setelah QRIS ditampilkan | ≥ 70% |
| Perpanjangan bulan pertama | ≥ 80% |
| Churn bulanan | ≤ 8% |
| Rasio pilihan tahunan | ≥ 30% — memperbaiki arus kas dan menekan churn |
| Rasio Max dari seluruh pelanggan | ≥ 15% — di bawah itu, selisih Rp20.000 tidak membeli apa pun yang cukup diinginkan |
| Upgrade Pro → Max dalam 90 hari pertama | ≥ 10% — menguji apakah batas Pro terasa mengikat pada orang yang tepat |

## 10. Ketergantungan

Tripay closed payment QRIS dan REST API NestJS untuk endpoint callback ([02 §3.5](../02-arsitektur-teknis.md#35-rest-api)). Callback diverifikasi dengan `X-Callback-Signature`, lalu status transaksi dibaca kembali dari API Tripay sebelum paket diaktifkan.
