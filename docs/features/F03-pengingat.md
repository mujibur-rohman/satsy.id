# F03 — Pengingat

Fase 1 · Versi 0.3 · 2026-09-07

## 1. Masalah

Pengingat adalah pekerjaan yang paling sering dilakukan pengguna dan paling tidak toleran terhadap kesalahan. Pengingat yang telat 15 menit sama tidak bergunanya dengan pengingat yang tidak pernah dikirim, dan satu kegagalan menghapus kepercayaan yang dibangun puluhan keberhasilan.

## 2. User story

> Sebagai **pengguna**, saya ingin **diingatkan tepat waktu di aplikasi chat yang sedang saya buka**, supaya **saya tidak perlu memasang alarm terpisah**.

> Sebagai **pengguna yang sedang sibuk saat pengingat datang**, saya ingin **menundanya dengan satu ketukan**, supaya **pengingat itu tidak hilang begitu saja**.

> Sebagai **pengguna dengan tagihan bulanan**, saya ingin **membuat pengingat berulang sekali saja**, supaya **saya tidak perlu mengaturnya tiap bulan**.

> Sebagai **orang yang mengurus orang lain**, saya ingin **bilang "ingatkan Budi jam 7 untuk lari pagi"**, supaya **saya tidak perlu mengingat sendiri untuk mengingatkan dia**.

## 3. Cakupan

**Termasuk:** pengingat sekali jalan dan berulang, snooze, penyelesaian, pembatalan, daftar pengingat, pengingat dengan pra-notifikasi, pengingat yang melibatkan orang lain (§4.5).

**Tidak termasuk:** pengingat berbasis lokasi, pengiriman langsung ke orang yang bukan pengguna satsy (§4.5), integrasi alarm sistem operasi.

### Kuota per paket

| Paket | Pengingat baru |
|-------|----------------|
| Gratis | 3 per hari |
| Trial · Pro · Max | tanpa batas |

Kuota gratis dihitung per **hari kalender di zona waktu pengguna** dan hanya menghitung **pembuatan**, bukan pengingat aktif. Pengingat berulang dihitung sekali saat dibuat, bukan setiap kali ia berbunyi — kalau tidak, satu pengingat harian akan menghabiskan sepertiga kuota setiap hari tanpa pengguna melakukan apa pun.

Snooze juga tidak menghitung kuota. Menunda pengingat adalah cara pengguna mengelola apa yang sudah ada; menagihnya kuota akan mengajari orang untuk tidak menunda, yang justru berarti pengingatnya diabaikan.

## 4. Perilaku

### 4.1 Pengiriman

Pengingat dijadwalkan sebagai delayed job BullMQ saat item dibuat, bukan lewat polling tabel. Polling per menit adalah cara fitur ini rusak diam-diam saat jumlah pengguna naik — ia bekerja sempurna sampai suatu hari tidak.

```
satsy: ⏰ Bayar listrik

       [ Selesai ]  [ Tunda 1 jam ]  [ Tunda besok ]
```

Isi pengingat pendek. Tidak ada basa-basi, tidak ada pengulangan konteks yang sudah jelas. Pengguna sedang di tengah sesuatu ketika ini datang.

Nadanya mengikuti persona ([F09 §4](F09-persona-dan-preferensi.md#4-persona)):

```
Asisten   09.00 — Bayar listrik.          15 menit lagi: berangkat gym.
Sobat     ⏰ Bayar listrik nih, sekarang   ⏰ 15 menit lagi berangkat gym — siap-siap ya.
          waktunya.
Mandor    ⏰ Bayar listrik. Sekarang.      ⏰ 15 menit lagi: berangkat gym. Gerak.
```

**Pengecualian emoji.** Prompt agent melarang emoji, tapi ⏰ di pengingat boleh dan memang harus ada. Pengingat bukan percakapan: ia di-scan sambil berjalan, dan ⏰ bekerja sebagai ikon yang menandai jenis pesan, bukan sebagai nada. Pengecualian ini berhenti di pengingat — balasan chat tetap tanpa emoji. Asisten juga tetap tanpa emoji di mana pun; itu memang karakternya, bukan kelalaian.

### 4.2 Snooze

| Pilihan | Efek |
|---------|------|
| Tunda 1 jam | `snoozed_until` = sekarang + 1 jam, status `snoozed` |
| Tunda besok | Besok, jam yang sama |
| Bebas ("tunda sampai jumat") | Diparsing seperti input waktu biasa |

### 4.3 Pengingat berulang

Disimpan sebagai RRULE di `items.recurrence`. Kemunculan berikutnya dijadwalkan **setelah** kemunculan sekarang diselesaikan atau lewat, bukan semuanya sekaligus di depan. Menjadwalkan seluruh deret di muka membuat perubahan aturan berulang jadi mimpi buruk.

```
Pengguna: tiap tanggal 1 ingetin bayar kos

satsy: Oke, tiap tanggal 1 jam 9 pagi aku ingetin bayar kos.
       Mulai 1 Oktober.

       [ Ganti waktu ]  [ Berhenti setelah beberapa kali ]
```

### 4.4 Ancang-ancang

Pengingat berbunyi tepat di `due_at`, dan untuk apa pun yang menuntut persiapan itu sudah terlambat: "nge-gym jam 7" berarti berangkat jam setengah 7.

`items.lead_minutes` adalah berapa menit sebelum `due_at` satsy memberi ancang-ancang. Isinya menghasilkan **dua pesan**: satu di `due_at - lead_minutes` berbunyi "15 menit lagi: nge-gym", satu lagi tepat waktu seperti biasa. NULL berarti satu pesan saja, di jamnya.

Jam yang disimpan tetap jam kejadian. Menggeser `due_at` untuk meniru efek yang sama akan membuat daftar pengingat menampilkan 06:45 untuk gym yang mulai jam 7.

Tiga aturan yang membuatnya tidak berisik:

- **Ancang-ancang tidak memiliki apa pun.** Ia tidak menandai `notified_at`, tidak menggeser pengulangan ke kejadian berikutnya, dan tidak ikut ke rangkuman kalau terlambat. Pesan tepat waktunya yang memegang semua itu.
- **Ancang-ancang yang sudah lewat dibatalkan, bukan dikirim.** Pengingat yang dibuat sepuluh menit sebelum waktunya dengan ancang-ancang satu jam mendapat satu pesan, bukan dua sekaligus.
- **Item yang ditunda tidak dapat ancang-ancang.** Menunda adalah pengguna menyebut sendiri kapan mau dihubungi; menyahutinya lebih awal justru gangguan yang tadi dia minta berhenti.

Rentangnya 1 menit sampai 7 hari, dijaga di service maupun di constraint tabel. Batas atas itu sengaja mencakup H-2, sehingga pra-notifikasi tagihan yang dulu dirancang terpisah cukup jadi `lead_minutes = 2880`.

### 4.5 Pengingat yang melibatkan orang lain

> "Ingatkan Budi jam 7 untuk lari pagi"

Kalimat ini terdengar sederhana, tapi menyembunyikan satu pertanyaan yang menentukan seluruh desainnya: **siapa yang mengirim pesannya?**

satsy **tidak** mengirim WhatsApp ke Budi. Nomor pool hanya boleh membalas orang yang menghubunginya lebih dulu ([F12](F12-ketahanan-kanal-whatsapp.md#8-deteksi-dan-failover)) — dan itu bukan aturan gaya, itu yang menjaga nomor tetap hidup. Fitur yang mengirim pesan ke nomor asing setiap hari akan membakar pool dalam hitungan minggu. Ditambah, menyimpan dan memakai nomor Budi tanpa persetujuan Budi adalah pemrosesan data pihak ketiga yang tidak punya dasar ([06](../06-privasi-keamanan-pdp.md#3-dasar-pemrosesan)).

Jadi yang diingatkan tetap **pengguna**, dengan pesan yang sudah siap dikirim.

```
Pengguna: ingatkan Budi jam 7 untuk lari pagi

satsy: Oke, jam 7 pagi aku ingetin kamu buat nge-chat Budi soal lari pagi.

       Aku nggak kirim langsung ke Budi ya — nanti kamu tinggal tekan
       tombolnya.
```

Jam 7:

```
satsy: ⏰ Ingetin Budi: lari pagi

       [ Kirim ke Budi ]  [ Selesai ]  [ Tunda 1 jam ]
```

"Kirim ke Budi" membuka WhatsApp atau Telegram dengan teks yang sudah terisi, dikirim **dari akun pengguna sendiri** ke kontaknya sendiri. Tidak menyentuh nomor pool, tidak butuh persetujuan Budi, dan pesan dari teman jauh lebih mungkin dibaca daripada pesan dari bot yang tidak dikenal.

**Kejelasan siapa yang mengingatkan adalah bagian paling penting dari fitur ini.** Pengguna yang mengira Budi sudah diingatkan padahal belum akan kehilangan kepercayaan lebih besar daripada kalau fitur ini tidak ada sama sekali. Karena itu konfirmasi pembuatan wajib menyatakan secara eksplisit bahwa satsy mengingatkan **kamu**, bukan Budi — dan tidak boleh diringkas jadi "oke, Budi bakal aku ingetin".

Kalimat "ingatkan Budi jam 7" dan "ingatkan aku jam 7 buat nyuruh Budi" menghasilkan hal yang sama, jadi tidak perlu ada pertanyaan klarifikasi. Ambiguitasnya tidak berbahaya.

**Kalau nomor Budi belum diketahui,** pengingat tetap dibuat — hanya tombol kirimnya yang tidak muncul, dan satsy menawarkan menyimpan kontaknya sekali. Menolak membuat pengingat karena kontaknya belum ada akan mengubah permintaan sederhana jadi formulir.

**Kalau Budi juga pengguna satsy,** pengiriman langsung ke kanal Budi menjadi mungkin dan aman — Budi sudah menyetujui menerima pesan dari satsy. Ini **tidak** dibangun di fase 1: butuh model persetujuan tersendiri (siapa yang boleh mengingatkan saya, dan bagaimana menolaknya), tanpa itu fitur ini jadi vektor spam antar pengguna. Dicatat sebagai kandidat fase 2, dan alasan kolom `target_contact_id` dirancang mengarah ke item kontak sejak sekarang.

## 5. Kriteria penerimaan

```gherkin
Skenario: Pengingat terkirim tepat waktu
  Diberikan pengingat dengan due_at pukul 09:00 WIB
  Ketika waktu mencapai 09:00 WIB
  Maka pesan pengingat terkirim dalam waktu kurang dari 60 detik dari waktu yang dijadwalkan

Skenario: Pengingat terkirim ke kanal utama pengguna
  Diberikan pengguna dengan primary_channel = whatsapp dan kedua kanal aktif
  Ketika pengingat jatuh tempo
  Maka pesan dikirim lewat WhatsApp saja, tidak ganda ke Telegram

Skenario: Kanal utama mati saat pengingat jatuh tempo
  Diberikan primary_channel = whatsapp dan sesi WhatsApp sedang terputus
  Ketika pengingat jatuh tempo
  Maka pesan dikirim lewat Telegram sebagai cadangan
  Dan pengguna diberi tahu bahwa WhatsApp sedang bermasalah

Skenario: Snooze menjadwalkan ulang, bukan membuat baru
  Diberikan pengingat baru saja terkirim
  Ketika pengguna menekan "Tunda 1 jam"
  Maka item yang sama berstatus snoozed dengan snoozed_until = sekarang + 1 jam
  Dan tidak ada item baru yang dibuat
  Dan pengingat terkirim lagi satu jam kemudian

Skenario: Pengingat berulang menjadwalkan kemunculan berikutnya
  Diberikan pengingat dengan recurrence FREQ=MONTHLY;BYMONTHDAY=1
  Ketika kemunculan bulan ini ditandai selesai
  Maka kemunculan bulan depan dijadwalkan
  Dan riwayat penyelesaian bulan ini tetap tercatat

Skenario: Zona waktu berubah menjadwalkan ulang
  Diberikan pengguna punya pengingat besok pukul 09:00 WIB
  Ketika pengguna mengubah zona waktu ke Asia/Makassar
  Maka pengingat tetap terkirim pukul 09:00 waktu setempat yang baru
  Dan pengguna diberi tahu bahwa jadwalnya menyesuaikan

Skenario: Pengiriman gagal dicoba ulang tanpa duplikasi
  Diberikan pengiriman pengingat gagal karena kanal error
  Ketika sistem mencoba ulang
  Maka idempotencyKey mencegah pesan yang sama terkirim dua kali
  Dan setelah 3 kegagalan, pengiriman beralih ke kanal cadangan

Skenario: Pengingat untuk orang lain mengingatkan pengguna, bukan orang itu
  Diberikan pengguna mengirim "ingatkan Budi jam 7 untuk lari pagi"
  Ketika pengingat dibuat
  Maka konfirmasi menyatakan bahwa satsy mengingatkan pengguna, bukan Budi
  Dan tidak ada pesan yang dikirim ke nomor Budi dari nomor pool mana pun

Skenario: Pengingat untuk orang lain menyediakan pesan siap kirim
  Diberikan pengingat dengan target_label "Budi" dan kontaknya tersimpan
  Ketika pengingat jatuh tempo
  Maka pesan berisi tombol yang membuka chat ke Budi dengan teks terisi
  Dan pengiriman terjadi dari akun pengguna sendiri

Skenario: Kontak belum tersimpan tidak memblokir pembuatan
  Diberikan pengguna menyebut nama yang belum ada di kontaknya
  Ketika pengingat dibuat
  Maka pengingat tetap dibuat dengan target_label saja
  Dan satsy menawarkan menyimpan kontaknya tepat satu kali

Skenario: Pengingat masa lalu tidak dikirim susulan menumpuk
  Diberikan worker mati selama 6 jam dan ada 4 pengingat yang terlewat
  Ketika worker hidup kembali
  Maka satsy mengirim satu pesan ringkas berisi keempatnya
  Dan bukan empat pesan terpisah
```

Skenario terakhir penting dan sering terlewat. Empat notifikasi beruntun setelah gangguan terasa seperti kerusakan, bukan pemulihan.

## 6. Data

`items` dengan `kind = 'reminder'`. Kolom yang relevan: `due_at`, `recurrence`, `recurrence_until`, `snoozed_until`, `status`, `completed_at`.

Untuk pengingat yang melibatkan orang lain (§4.5):

```sql
ALTER TABLE items ADD COLUMN target_contact_id UUID REFERENCES items(id);  -- item kind='contact'
ALTER TABLE items ADD COLUMN target_label      TEXT;                        -- "Budi", saat kontak belum ada
```

`target_label` selalu terisi kalau ada orang yang disebut; `target_contact_id` menyusul kalau kontaknya tersimpan. Memisahkan keduanya berarti pengingat tetap bisa dibuat sebelum kontaknya ada.

Indeks `idx_items_due` menopang seluruh fitur ini.

## 7. Edge case

| Kasus | Penanganan |
|-------|------------|
| Pengingat untuk waktu yang sudah lewat | Ditolak halus saat pembuatan, digeser ke kemunculan berikutnya |
| Pengingat berulang dengan tanggal 31 di bulan Februari | Ikuti perilaku RRULE standar: kemunculan yang tidak valid dilewati |
| Ribuan pengingat aktif satu pengguna | Batas wajar: 500 pengingat aktif. Di atas itu, tawarkan pembersihan. |
| Pengguna menghapus akun dengan pengingat terjadwal | Semua delayed job dibatalkan |
| Pengguna downgrade ke paket gratis dengan 50 pengingat aktif | Pengingat yang ada tetap jalan, termasuk yang berulang; hanya pembuatan baru yang dibatasi 3/hari |
| Pengguna gratis memakai 3 kuota lalu mengirim capture keempat | Pesannya tetap disimpan sebagai catatan kalau kuota catatan masih ada; satsy menjelaskan kuota pengingat pulih tengah malam |
| Dua perangkat menekan "Selesai" bersamaan | Idempoten; penyelesaian kedua tidak berefek |
| Pengguna mengira Budi sudah diterima pengingatnya | Dicegah di konfirmasi pembuatan, yang wajib menyatakan satsy mengingatkan pengguna. Ini kegagalan kepercayaan terburuk di fitur ini. |
| Nama yang disebut cocok dengan beberapa kontak | Tanyakan sekali dengan daftar pilihan; jangan menebak |
| Kontak dihapus sementara pengingatnya masih aktif | Pengingat tetap jalan dengan `target_label`; tombol kirim hilang |
| Pengguna meminta satsy mengirim langsung ke Budi | Tolak dengan penjelasan singkat dan tawarkan tombol kirim. Jangan pernah dilonggarkan — ini yang menjaga nomor pool. |

## 8. Metrik

| Metrik | Target |
|--------|--------|
| Keterlambatan pengiriman | p95 < 60 detik, p99 < 180 detik |
| Tingkat kegagalan pengiriman | < 0,5% |
| Tingkat penyelesaian pengingat | ≥ 60% ditandai selesai dalam 24 jam |
| Tingkat snooze | Dipantau; > 40% menandakan waktu default salah |
| Tombol "Kirim ke X" ditekan | ≥ 50% dari pengingat yang melibatkan orang lain |
| Salah paham "satsy kirim ke Budi" | Dipantau lewat keluhan; target 0 |

## 9. Ketergantungan

Scheduler Worker, Channel Gateway, [F02](F02-smart-capture.md) untuk pembuatan.
