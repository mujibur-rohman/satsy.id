# F11 — Langganan & Pembayaran

Fase 1 · Versi 0.1 · 2026-09-04

## 1. Masalah

Kemauan membayar harus diuji sedini mungkin. Menunda monetisasi sampai "produknya matang" berarti membangun berbulan-bulan tanpa tahu apakah ada yang mau membayarnya.

Pada saat yang sama, pembayaran adalah tempat friksi paling mahal: setiap langkah tambahan antara "mau bayar" dan "sudah bayar" menghapus sebagian pengguna yang sudah yakin.

## 2. Paket

| Paket | Harga | Isi |
|-------|-------|-----|
| **Gratis** | Rp0 | Telegram saja. 20 capture/bulan, 10 pengingat aktif, morning brief 3×/minggu, memori 30 hari, tanpa lampiran |
| **Trial Pro** | Rp0 · 7 hari | Seluruh isi Pro Bulanan, tanpa pembayaran di muka. Sekali per akun Google. Batas 150 giliran AI. |
| **Pro Bulanan** | Rp29.000 | Telegram + WhatsApp, capture wajar tanpa batas, pengingat tanpa batas, proaktif penuh, memori permanen, lampiran 2 GB |
| **Pro Tahunan** | Rp249.000 | Sama, hemat 28% |
| **Bareng** | Rp79.000/bln | Isi Pro untuk 3 pengguna + satsy di maks 3 grup Telegram, kuota grup 150 giliran/bulan. Pemilik yang membayar dan mengundang; tiap anggota tetap masuk lewat akun Google sendiri. Lihat [F13](F13-grup-dan-paket-bareng.md) |
| **Promo peluncuran** | Rp149.000/tahun | 500 pengguna pertama, harga terkunci selamanya |

Batas wajar pakai Pro: **400 giliran AI/bulan** (~13/hari). Di atas itu satsy tetap melayani dengan model yang lebih murah, dan pengguna diberi tahu.

Angka ini diturunkan dari titik impas, bukan dipilih karena bulat: biaya tetap per pengguna Rp6.667, menyisakan Rp22.333 untuk AI percakapan, yang habis di ~485 giliran ([05](../05-unit-economics.md#titik-impas)). Batas 400 memberi jarak aman dan masih jauh di atas pemakaian pengguna sedang (240 giliran).

### Trial 7 hari

Trial diambil saat onboarding ([F01](F01-onboarding-dan-kanal.md#43-pemilihan-paket)) dan **tidak meminta pembayaran di muka**.

Konsekuensi yang harus dipahami sejak awal: **QRIS adalah push payment.** Pengguna yang menarik uangnya sendiri; tidak ada instrumen tersimpan yang bisa ditagih otomatis. Trial ini karena itu tidak pernah berubah jadi langganan dengan sendirinya — di hari ke-7 pengguna harus membayar manual, dan kalau tidak, akun turun ke Gratis.

Ini menukar konversi otomatis dengan jangkauan pasar. Mensyaratkan kartu atau e-wallet ter-tokenisasi di depan akan memungkinkan auto-charge, tapi memotong mayoritas pengguna Indonesia yang membayar lewat QRIS. Pertukaran ini dipilih sadar, dan konsekuensinya muncul di target konversi: trial → berbayar ditargetkan 25%, jauh di bawah angka lazim trial berkartu.

Penjagaan terhadap penyalahgunaan, karena tidak ada gesekan pembayaran di depan:

| Penjagaan | Nilai | Alasan |
|-----------|-------|--------|
| Satu trial per akun Google | `users.trial_used_at`, tidak direset oleh penghapusan akun | Google OAuth membuat pembuatan akun massal jauh lebih mahal daripada email |
| Batas giliran AI selama trial | 150 | Pemakaian normal 7 hari ~90 giliran; longgar untuk pengguna asli, mengikat untuk penyalahguna |
| Biaya satu trial penuh | ~Rp3.500 | Pada target konversi 25%, biaya akuisisi lewat trial ~Rp14.000 per pembayar |

WhatsApp aktif selama trial. Menahannya menghapus alasan utama orang mencoba Pro.

Batasan paket gratis bukan angka arbitrer. Setiap pengguna gratis berbiaya ~Rp2.770/bulan, dan pada konversi 8% setiap pembayar "membawa" 12,5 pengguna gratis. Batas yang longgar mengubah paket gratis dari alat akuisisi menjadi lubang biaya.

## 3. Alur pembayaran

Seluruh alur dimulai dan berakhir di chat. Dashboard adalah alternatif, bukan keharusan.

```
Pengguna: upgrade

satsy: Pro Rp29.000/bulan. Yang kamu dapat:
       • WhatsApp, bukan cuma Telegram
       • Capture dan pengingat tanpa batas
       • Brief pagi tiap hari, bukan 3× seminggu
       • Memori permanen — sekarang kamu kehilangan catatan setelah 30 hari

       Atau Rp249.000/tahun (hemat 28%).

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
- **QRIS sebagai default.** MDR 0,7% (Rp203 dari Rp29.000) versus Virtual Account yang biaya tetapnya Rp4.000 — 14% dari harga langganan. VA hanya masuk akal untuk paket tahunan.
- **Manfaat dinyatakan dengan kerugian konkret pengguna saat ini** ("sekarang kamu kehilangan catatan setelah 30 hari"), bukan daftar fitur generik.
- **Aktivasi langsung mengalir ke langkah berikutnya** — penautan WhatsApp adalah momen nilai berikutnya, bukan ucapan terima kasih.

## 4. Perpanjangan dan kegagalan

Berlangganan berulang lewat QRIS di Indonesia tidak semulus kartu kredit. Rancangannya:

Alur ini berlaku sama untuk akhir trial dan akhir periode berlangganan — keduanya berakhir tanpa penagihan otomatis.

| Waktu | Tindakan |
|-------|----------|
| H-3 sebelum berakhir | Pengingat di chat dengan tautan bayar |
| H-0 | Pengingat kedua |
| H+1 sampai H+3 | Masa tenggang. Layanan penuh tetap jalan. |
| H+4 | Turun ke paket gratis. Data tidak dihapus. |
| H+4 sampai H+34 | Data Pro dipertahankan penuh; upgrade mengembalikannya seketika |
| H+35 | Memori di atas batas gratis mulai kedaluwarsa, dengan pemberitahuan sebelumnya |

**Data tidak pernah dihapus karena tidak membayar.** Pengguna yang berhenti sebulan lalu kembali harus menemukan semuanya utuh. Menghapus data pengguna yang berhenti membayar adalah cara memastikan mereka tidak pernah kembali.

## 5. Kriteria penerimaan

```gherkin
Skenario: Upgrade selesai di dalam chat
  Diberikan pengguna paket gratis mengetik "upgrade"
  Ketika dia memilih paket dan membayar lewat QRIS
  Maka plan berubah menjadi pro dalam waktu kurang dari 30 detik setelah webhook diterima
  Dan seluruh alur terjadi di dalam chat tanpa membuka browser

Skenario: Trial berakhir tanpa pembayaran turun ke gratis
  Diberikan pengguna trial mencapai hari ke-8 tanpa membayar
  Ketika langganan dievaluasi
  Maka plan berubah menjadi gratis
  Dan kanal WhatsApp dinonaktifkan
  Dan tidak ada data yang dihapus

Skenario: Trial tidak bisa diambil dua kali
  Diberikan users.trial_used_at sudah terisi
  Ketika pengguna meminta trial lagi
  Maka permintaan ditolak dengan tawaran berlangganan langsung

Skenario: Batas giliran trial ditegakkan
  Diberikan pengguna trial sudah memakai 150 giliran AI
  Ketika dia mengirim pesan berikutnya
  Maka satsy memberi tahu batas trial tercapai dan menawarkan berlangganan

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

Skenario: Penurunan paket tidak menghapus data
  Diberikan pengguna Pro dengan 500 memori turun ke paket gratis
  Ketika penurunan diterapkan
  Maka seluruh memori tetap ada dan bisa dicari
  Dan hanya pembuatan baru yang dibatasi kuota

Skenario: Batas wajar pakai diberitahukan, bukan diblokir diam-diam
  Diberikan pengguna Pro mencapai 400 giliran AI bulan ini
  Ketika dia mengirim pesan berikutnya
  Maka satsy tetap membalas
  Dan memberi tahu sekali bahwa dia sedang di atas batas wajar
  Dan tidak mengulang pemberitahuan itu di setiap pesan

Skenario: Kuota paket gratis habis
  Diberikan pengguna gratis sudah memakai 20 capture bulan ini
  Ketika dia mengirim capture ke-21
  Maka pesannya tetap disimpan sebagai catatan
  Dan satsy menjelaskan batasnya dan menawarkan upgrade
```

## 6. Data

`subscriptions`, `payments`, `usage_counters`, `users.plan`, `users.plan_expires_at`. Lihat [03](../03-model-data.md#subscriptions--payments).

`price_idr` disimpan di baris langganan, bukan diambil dari tabel harga saat perpanjangan. Ini yang membuat janji "harga terkunci selamanya" benar-benar bisa dipenuhi.

## 7. Penegakan kuota

Kuota diperiksa dari `usage_counters`, bukan dihitung ulang dari `messages` setiap kali. Penghitungan ulang bekerja sampai jumlah pesan besar, lalu diam-diam menjadi bottleneck.

Penambah counter dijalankan dalam transaksi yang sama dengan pencatatan pesan, supaya tidak bisa terjadi pemakaian yang tidak terhitung.

## 8. Edge case

| Kasus | Penanganan |
|-------|------------|
| Pengguna bayar dua kali karena tidak sabar | Deteksi, perpanjang periode alih-alih menagih ganda, beri tahu |
| Webhook tidak pernah datang padahal dana terpotong | Rekonsiliasi harian dengan gateway; sediakan perintah `/cekbayar` |
| Pengguna minta refund | Prosedur manual di fase 1; catat di `audit_log` |
| Langganan aktif tapi akun dihapus | Batalkan langganan berulang, catat, proses refund pro rata secara manual |
| Pembayaran berhasil saat pengguna sudah Pro | Perpanjang periode, jangan buat langganan kedua |
| Perubahan harga daftar | Hanya berlaku untuk langganan baru |

## 9. Metrik

| Metrik | Target |
|--------|--------|
| Konversi gratis → berbayar | ≥ 8% |
| Penyelesaian alur bayar setelah QRIS ditampilkan | ≥ 70% |
| Perpanjangan bulan pertama | ≥ 80% |
| Churn bulanan | ≤ 8% |
| Rasio pilihan tahunan | ≥ 30% — memperbaiki arus kas dan menekan churn |

## 10. Ketergantungan

Payment gateway (Midtrans, Xendit, atau Mayar — belum diputuskan, lihat pertanyaan terbuka #4 di [01](../01-spesifikasi-produk.md#12-pertanyaan-yang-masih-terbuka)), REST API NestJS untuk endpoint webhook ([02 §3.5](../02-arsitektur-teknis.md#35-rest-api)).
