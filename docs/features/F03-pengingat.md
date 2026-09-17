# F03 — Pengingat

Fase 1 · Versi 0.3 · 2026-09-07

## 1. Masalah

Pengingat adalah pekerjaan yang paling sering dilakukan pengguna dan paling tidak toleran terhadap kesalahan. Pengingat yang telat 15 menit sama tidak bergunanya dengan pengingat yang tidak pernah dikirim, dan satu kegagalan menghapus kepercayaan yang dibangun puluhan keberhasilan.

## 2. User story

> Sebagai **pengguna**, saya ingin **diingatkan tepat waktu di aplikasi chat yang sedang saya buka**, supaya **saya tidak perlu memasang alarm terpisah**.

> Sebagai **pengguna yang sedang sibuk saat pengingat datang**, saya ingin **menundanya dengan satu ketukan**, supaya **pengingat itu tidak hilang begitu saja**.

> Sebagai **pengguna dengan tagihan bulanan**, saya ingin **membuat pengingat berulang sekali saja**, supaya **saya tidak perlu mengaturnya tiap bulan**.

## 3. Cakupan

**Termasuk:** pengingat sekali jalan dan berulang, snooze, penyelesaian, pembatalan, daftar pengingat, pengingat dengan pra-notifikasi.

**Tidak termasuk:** pengingat berbasis lokasi, pengiriman langsung ke orang lain, integrasi alarm sistem operasi.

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

Skenario: Pengingat masa lalu tidak dikirim susulan menumpuk
  Diberikan worker mati selama 6 jam dan ada 4 pengingat yang terlewat
  Ketika worker hidup kembali
  Maka satsy mengirim satu pesan ringkas berisi keempatnya
  Dan bukan empat pesan terpisah
```

Skenario terakhir penting dan sering terlewat. Empat notifikasi beruntun setelah gangguan terasa seperti kerusakan, bukan pemulihan.

## 6. Data

`items` dengan `kind = 'reminder'`. Kolom yang relevan: `due_at`, `recurrence`, `recurrence_until`, `snoozed_until`, `status`, `completed_at`.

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

## 8. Metrik

| Metrik | Target |
|--------|--------|
| Keterlambatan pengiriman | p95 < 60 detik, p99 < 180 detik |
| Tingkat kegagalan pengiriman | < 0,5% |
| Tingkat penyelesaian pengingat | ≥ 60% ditandai selesai dalam 24 jam |
| Tingkat snooze | Dipantau; > 40% menandakan waktu default salah |

## 9. Ketergantungan

Scheduler Worker, Channel Gateway, [F02](F02-smart-capture.md) untuk pembuatan.
