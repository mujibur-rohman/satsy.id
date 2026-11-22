# F01 — Onboarding & Penautan Kanal

Fase 1 · Versi 0.3 · 2026-09-07

## 1. Masalah

Onboarding adalah tempat 21% pengguna hilang selamanya. Setiap layar, setiap pertanyaan, setiap izin yang diminta sebelum pengguna merasakan nilai produk adalah kesempatan untuk kehilangan mereka.

Rancangan ini memilih **pendaftaran web lebih dulu**, dengan konsekuensi yang harus dipikul secara sadar: pengguna melewati tiga langkah — masuk Google, survei singkat, pilih paket — sebelum menyentuh produknya. Itu gesekan nyata di titik paling rapuh.

Alasan menerimanya: username bot Telegram bersifat publik, jadi siapa pun yang menebaknya bisa memicu `/start`. Tanpa gerbang di depan, tidak ada cara membedakan pengguna terdaftar dari orang asing, tidak ada identitas untuk mengikat langganan, dan tidak ada dasar untuk menagih. Gerbang itu harus ada di suatu tempat, dan menempatkannya di web lebih murah daripada membangun otentikasi di dalam chat.

Dua hal yang dulu jadi masalah kini selesai gratis di web: **zona waktu** terbaca langsung dari browser, dan **identitas** datang dari Google. Keduanya tidak perlu ditanyakan.


## 2. User story

> Sebagai **orang yang baru menemukan satsy**, saya ingin **mendaftar dengan satu klik lewat akun Google saya**, supaya **saya tidak perlu membuat kata sandi baru atau mengingat satu kredensial lagi**.

> Sebagai **pengguna baru**, saya ingin **mencoba versi berbayarnya tanpa membayar dulu**, supaya **saya tahu ini sepadan sebelum mengeluarkan uang**.

> Sebagai **pengguna yang sudah berlangganan**, saya ingin **menghubungkan WhatsApp saya dari mana pun saya sedang berada — web atau Telegram**, supaya **saya tidak dipaksa pindah aplikasi hanya untuk menyalakan satu fitur**.

> Sebagai **pengguna yang peduli privasi**, saya ingin **tahu persis apa yang akan satsy kirim ke saya dan kapan**, supaya **saya bisa memutuskan sendiri, bukan disetel diam-diam**.

## 3. Cakupan

**Termasuk:** pendaftaran Google OAuth, survei onboarding, pemilihan paket, trial 7 hari, deteksi zona waktu otomatis, pemilihan kanal, penautan Telegram lewat deep link, penautan WhatsApp dari onboarding/web/Telegram, gerbang `/start` untuk akun tak dikenal, pemulihan akun.

**Tidak termasuk:** login email/password, login sosial selain Google, onboarding penuh di dalam chat, pembuatan akun dari Telegram.

Google adalah **satu-satunya** cara masuk. Tidak ada kata sandi di mana pun di sistem ini — tidak ada yang bisa bocor, tidak ada alur lupa-kata-sandi yang harus dibangun, dan tidak ada tabel kredensial yang harus dilindungi. Ini juga menggantikan kode masuk dari chat yang sebelumnya dirancang di [F10](F10-dashboard-web.md).

## 4. Alur

### 4.1 Pendaftaran (web)

```
satsy.id → [ Lanjutkan dengan Google ]
```

Satu tombol. Tidak ada form. Setelah OAuth kembali, akun dibuat dan zona waktu
langsung disimpan dari browser:

```js
Intl.DateTimeFormat().resolvedOptions().timeZone   // → "Asia/Jakarta"
```

Ini memisahkan WIB / WITA / WIT dengan benar tanpa satu pun pertanyaan. Nilainya
disimpan sebagai IANA timezone, bukan singkatan, karena hanya bentuk itu yang
menangani perubahan aturan waktu di masa depan. Locale publik (`id-ID` atau
`en-US`) ikut dibawa dalam OAuth `state` yang ditandatangani dan menjadi locale
awal akun baru. Login ulang tidak menimpa locale atau zona waktu yang sudah
dipilih pengguna.

### 4.2 Survei onboarding

Dua pertanyaan, satu layar, keduanya bisa dilewati. Layar kenalan memakai maskot Satsy yang sudah ada.

1. **Apa yang paling sering bikin kamu keteteran?** Bisa pilih lebih dari satu: lupa jadwal atau janji (`reminders`), tugas menumpuk (`tasks`), catatan tercecer (`notes`), sulit menemukan foto/dokumen (`files`).
2. **Kamu maunya Satsy ngobrol seperti apa?** Asisten (`ringkas`), Sobat (`ramah`), atau Mandor (`tegas`), masing-masing disertai deskripsi singkat.

Pilihan persona langsung menjadi preferensi akun. Jika dilewati, kebutuhan kosong dan persona Sobat. Setelah Telegram terhubung, kebutuhan pertama yang dipilih menentukan satu ajakan mencoba fitur, dalam bahasa akun dan gaya persona. Ajakan unggah file hanya diberikan pada paket yang mendukung media; akun gratis diberi alternatif catatan. Jawaban survei bukan perintah untuk membuat tugas/pengingat otomatis.

### 4.3 Pemilihan paket

```
┌───────────────────────┐  ┌───────────────────────┐  ┌───────────────────────┐
│ Gratis                │  │ Pro — coba 7 hari     │  │ Max                   │
│ Rp0                   │  │ gratis, lalu Rp29.000 │  │ Rp49.000/bulan        │
│                       │  │                       │  │                       │
│ • Telegram saja       │  │ • Telegram + WhatsApp │  │ • Semua isi Pro       │
│ • 3 pengingat/hari    │  │ • Pengingat unlimited │  │ • Semuanya unlimited  │
│ • 3 tugas/hari        │  │ • 15 tugas/hari       │  │ • File 35 GB          │
│ • 3 acara/bulan       │  │ • 10 acara/bulan      │  │ • Catatan unlimited   │
│ • 5 catatan, permanen │  │ • 50 catatan          │  │ • Masuk grup WA &     │
│ • Tanpa file & voice  │  │ • Voice, file 15 GB   │  │   Telegram (segera)   │
│                       │  │ • Sync Google Calendar│  │ • PDF tools           │
│ [ Mulai gratis ]      │  │ [ Coba 7 hari ]       │  │ [ Pilih Max ]         │
└───────────────────────┘  └───────────────────────┘  └───────────────────────┘

        Nggak perlu masukin pembayaran sekarang buat nyoba Pro.
```

**Trial hanya ada di Pro, bukan Max.** Menawarkan trial di kolom termahal membuat orang memilihnya karena gratis, bukan karena butuh — lalu turun ke Gratis di hari ke-8 setelah terbiasa dengan batas yang tidak akan mereka bayar. Pro adalah paket yang trial-nya ingin dikonversi, jadi Pro yang di-trial-kan.

Dua barisnya bertanda "segera", dan itu masalah yang harus dilihat apa adanya: setelah keduanya dikeluarkan, yang tersisa sebagai pembeda Max hanyalah hilangnya batas dan penyimpanan 35 GB. Itu cukup untuk pengguna yang benar-benar membentur batas Pro, dan tidak cukup untuk siapa pun di hari pertama — alasan lain kolom ini tidak ditargetkan untuk dijual di layar onboarding.

**Max ditampilkan sejak onboarding meski hampir tidak akan dipilih di sini.** Fungsinya bukan menjual di hari pertama — orang yang belum pernah memakai produknya tidak tahu apakah dia butuh tanpa batas. Fungsinya adalah membuat Rp29.000 terbaca sebagai pilihan tengah, dan menanam bahwa ada tempat untuk pindah nanti. Konversi Max yang sebenarnya terjadi saat pengguna Pro membentur batasnya ([F11 §9](F11-langganan-dan-pembayaran.md#9-metrik)).

**Trial tidak meminta pembayaran di muka.** Konsekuensinya harus dipahami: QRIS adalah *push payment* — pengguna yang menarik uangnya sendiri — sehingga tidak ada mekanisme menagih otomatis di hari ke-8. Trial ini karena itu **tidak** berubah jadi langganan dengan sendirinya. Di hari ke-7 pengguna diminta membayar manual; kalau tidak, akun turun ke Gratis tanpa kehilangan data.

Ini menukar konversi otomatis dengan jangkauan pasar, dan itu pertukaran yang benar untuk Indonesia — mayoritas pembayaran konsumen lewat QRIS, dan mensyaratkan kartu di depan akan memotong lebih banyak pengguna daripada yang diselamatkan oleh auto-charge. Rinciannya di [F11](F11-langganan-dan-pembayaran.md).

Karena tidak ada pembayaran di depan, trial harus dijaga dari penyalahgunaan:

- **Satu trial per akun yang masih hidup.** Ditandai di `users.trial_used_at`. Hapus akun menghapus identitas Google dan seluruh baris pengguna, sehingga daftar ulang diperlakukan sebagai akun baru.
- **Batas pemakaian selama trial: 150 giliran AI.** Pemakaian normal 7 hari ada di ~90 giliran ([05](../05-unit-economics.md#3-biaya-ai-percakapan-per-bulan)), jadi batas ini longgar untuk pengguna asli dan mengikat untuk yang menyalahgunakan. Biaya satu trial penuh ~Rp3.500.
- **WhatsApp aktif selama trial.** Menahannya menghapus alasan utama orang mencoba Pro.

*4.4 — persetujuan pesan proaktif — dihapus bersama fiturnya. Nomor setelahnya sengaja tidak digeser: belasan komentar di kode merujuk `F01 §4.x`, dan menggesernya menukar satu celah kecil di sini dengan belasan rujukan yang menunjuk bagian yang salah.*

### 4.5 Pemilihan kanal

Langkah terakhir onboarding. Pengguna memilih sendiri mau memakai satsy di mana — pilihan yang tersedia bergantung paket.

**Trial, Pro, dan Max** — boleh salah satu, boleh dua-duanya:

```
Terakhir — mau pakai satsy di mana?

┌────────────────────────────┐  ┌────────────────────────────┐
│ [✓] Telegram               │  │ [✓] WhatsApp               │
│     Langsung nyambung      │  │     Butuh satu langkah lagi│
└────────────────────────────┘  └────────────────────────────┘

Pilih dua-duanya juga boleh — datanya sama, tinggal chat dari mana aja.

                                                   [ Lanjut ]
```

**Gratis** — Telegram saja, dengan WhatsApp terlihat tapi terkunci:

```
Terakhir — mau pakai satsy di mana?

┌────────────────────────────┐  ┌────────────────────────────┐
│ [✓] Telegram               │  │ 🔒  WhatsApp               │
│     Langsung nyambung      │  │     Cuma di Pro & Max      │
│                            │  │     [ Coba gratis 7 hari ] │
└────────────────────────────┘  └────────────────────────────┘

                                                   [ Lanjut ]
```

WhatsApp ditampilkan, bukan disembunyikan. Pengguna gratis perlu tahu apa yang mereka lewatkan, dan ini titik paling wajar untuk menawarkan trial — pengguna sedang memikirkan cara memakai produknya, bukan sedang diinterupsi.

**Minimal satu kanal wajib dipilih.** satsy hidup di dalam chat; akun tanpa kanal adalah akun yang tidak bisa dipakai sama sekali.

Kalau keduanya dipilih, **Telegram ditautkan lebih dulu** karena prosesnya seketika lewat deep link, sementara WhatsApp menuntut pengguna menyalin kode dan berpindah aplikasi. Menyelesaikan yang instan lebih dulu berarti pengguna sudah punya kanal yang berfungsi sebelum menghadapi langkah yang lebih repot — dan kalau dia menyerah di tengah jalan pada WhatsApp, dia tetap punya satsy yang bekerja.

### 4.6 Penautan Telegram

Pengguna diarahkan ke Telegram lewat **deep link** yang membawa token sekali pakai:

```
[ Buka satsy di Telegram ]  →  https://t.me/satsy_bot?start=lnk_7K2M9QX4
```

Bot menerima token itu sebagai argumen `/start`, mencocokkannya ke akun, dan mengikat `channel_links` tanpa pengguna mengetik apa pun. Token berlaku 30 menit dan sekali pakai.

```
satsy: Halo, Rina. Akun kamu udah nyambung.

       Cara pakainya cuma satu: kirim aja apa pun ke sini.
       Mau ngingetin sesuatu, nyimpen catatan, atau lempar foto struk —
       aku yang urus sisanya.

       Coba sekarang: ketik sesuatu yang kamu takut lupa minggu ini.
```

Kalau pengguna juga memilih WhatsApp, tawaran menautkannya menyusul **setelah capture pertama berhasil** — bukan langsung menempel di pesan sambutan. Pengguna yang baru saja melihat satsy bekerja jauh lebih mau menempuh satu langkah tambahan daripada pengguna yang belum melihat apa pun.

### 4.7 Gerbang `/start`

Username bot bersifat publik. `/start` tanpa token yang sah, dari akun Telegram yang belum tertaut:

```
satsy: Hai! Buat pakai satsy, daftar dulu di satsy.id — gratis, tinggal
       masuk pakai akun Google.

       Nanti dari sana kamu bakal diarahin balik ke sini otomatis.

       [ Daftar di satsy.id ]
```

Bot **tidak** membuat akun, tidak menyimpan pesan, dan tidak memproses apa pun dari akun yang belum tertaut. Ini juga membatasi biaya: tanpa gerbang, siapa pun yang menemukan bot bisa memakai anggaran AI tanpa identitas yang bisa ditagih.

### 4.8 Penautan WhatsApp

WhatsApp tersedia untuk Pro, Max, dan selama trial. Bisa dimulai dari tiga tempat, semuanya bermuara ke alur yang sama:

- **Saat onboarding** — kalau dipilih di layar pemilihan kanal (§4.5)
- **Dari web** — Pengaturan → Kanal → "Hubungkan WhatsApp"
- **Dari Telegram** — ketik "hubungkan whatsapp", atau lewat tombol yang ditawarkan setelah capture pertama

```
satsy: Simpan nomor ini: +62 8xx-xxxx-xxxx
       Lalu kirim kode ini ke sana lewat WhatsApp: SATSY-7K2M

       Kodenya berlaku 15 menit.

[Pengguna mengirim SATSY-7K2M ke nomor WhatsApp]

satsy (di WhatsApp): Ketemu! WhatsApp kamu udah nyambung ke akun satsy.
                     Mulai sekarang bisa chat dari sini atau Telegram —
                     datanya sama.

satsy (di Telegram): WhatsApp kamu (+62 812 xxxx xx89) udah nyambung.
```

Konfirmasi dikirim ke **semua** kanal yang tertaut, apa pun tempat penautan dimulai. Pengguna yang memulai dari web menutup laptopnya dan tetap tahu prosesnya berhasil.

Alasan arah penautan seperti ini — pengguna yang mengirim ke satsy, bukan sebaliknya: nomor tidak resmi yang mengirim pesan pertama ke nomor asing adalah pola perilaku yang paling cepat memicu pemblokiran. Membiarkan pengguna memulai membuat percakapan terlihat wajar. Lihat [F12](F12-ketahanan-kanal-whatsapp.md).

**WhatsApp saja adalah pilihan yang sah,** dan pengguna tidak didesak menambahkan Telegram. Yang perlu dirancang adalah jalur darurat: kanal WhatsApp berjalan di atas jalur tidak resmi dan nomornya bisa terblokir di luar kendali kita ([F12](F12-ketahanan-kanal-whatsapp.md)).

Saat itu terjadi, pengguna WhatsApp-saja diberi tahu lewat **email dan dashboard** — bukan lewat nomor pool lain. Alamat emailnya sudah terverifikasi lewat Google sejak pendaftaran, jadi jalur ini gratis dan selalu ada.

Alasan bukan "hubungi dari nomor lain": satu nomor pool melayani ~150 pengguna, jadi menghubungi mereka dari nomor pengganti berarti nomor itu mengirim pesan pertama ke ~150 nomor asing sekaligus — persis pola yang memicu blokir. Pemulihan seperti itu membakar nomor berikutnya dan berpotensi berantai ke seluruh pool. Aturan "pengguna selalu mengirim duluan" tetap berlaku bahkan saat pemulihan; email yang membawa pengguna kembali, bukan nomor yang mengejar pengguna.

Catatan ekonomi yang tetap berlaku: pengguna yang juga menautkan Telegram lebih murah dilayani, karena setiap pesan yang lewat sana adalah pesan yang tidak membebani nomor WhatsApp pool ([05](../05-unit-economics.md#4-biaya-lain-per-pengguna-pro-per-bulan)). Itu alasan menyarankan dua kanal di layar pemilihan — sebagai saran, bukan syarat.

### 4.9 Pemulihan akun

Akun terikat ke identitas Google, jadi pemulihan hampir selalu sepele: masuk lagi dengan Google yang sama, semua kanal tetap tertaut.

- **Kehilangan akses Telegram atau ganti nomor WhatsApp:** masuk ke web, lepas kanal lama, tautkan yang baru.
- **Kehilangan akses akun Google:** ini satu-satunya kasus yang benar-benar buntu. Pemulihan manual lewat verifikasi kepemilikan kanal yang masih aktif, ditambah bukti pembayaran. Kasus langka; jangan bangun otomatisasi untuk ini di fase 1.

Ketergantungan tunggal pada Google adalah pertukaran sadar: menghilangkan seluruh permukaan serangan kata sandi, dengan harga satu titik kegagalan yang tidak kita kendalikan.

## 5. Kriteria penerimaan

```gherkin
Skenario: Pendaftaran hanya butuh satu klik
  Diberikan pengunjung baru di satsy.id
  Ketika dia menekan "Lanjutkan dengan Google" dan menyetujui izin
  Maka akun dibuat tanpa form tambahan apa pun
  Dan tidak ada kata sandi yang diminta atau disimpan di titik mana pun

Skenario: Zona waktu terdeteksi tanpa ditanyakan
  Diberikan pengguna mendaftar dari browser dengan zona waktu Asia/Makassar
  Ketika akun dibuat
  Maka users.timezone bernilai "Asia/Makassar"
  Dan tidak ada pertanyaan zona waktu yang ditampilkan selama onboarding

Skenario: Survei bisa dilewati tanpa memblokir
  Diberikan pengguna berada di layar survei onboarding
  Ketika dia menekan "Lewati"
  Maka onboarding berlanjut ke pemilihan paket
  Dan user_preferences memakai nilai default

Skenario: Trial dimulai tanpa data pembayaran
  Diberikan pengguna baru memilih "Coba 7 hari"
  Ketika trial dimulai
  Maka tidak ada metode pembayaran yang diminta
  Dan users.plan bernilai "trial" dengan plan_expires_at 7 hari ke depan
  Dan tidak ada baris subscriptions yang dibuat
  Dan WhatsApp tersedia selama masa itu

Skenario: Trial hanya sekali per akun Google
  Diberikan pengguna sudah pernah memakai trial dan turun ke paket gratis
  Ketika dia mencoba memulai trial lagi
  Maka permintaan ditolak dengan penjelasan
  Dan users.trial_used_at tetap berisi waktu trial pertama

Skenario: Trial berakhir tanpa pembayaran
  Diberikan trial pengguna mencapai hari ke-8 tanpa pembayaran
  Ketika langganan dievaluasi
  Maka akun turun ke paket gratis
  Dan kanal WhatsApp dinonaktifkan
  Dan tidak ada data yang dihapus

Skenario: Pengguna trial bisa memilih dua kanal sekaligus
  Diberikan pengguna yang memilih trial berada di layar pemilihan kanal
  Ketika dia mencentang Telegram dan WhatsApp lalu menekan "Lanjut"
  Maka penautan Telegram dijalankan lebih dulu
  Dan penautan WhatsApp ditawarkan setelah capture pertama berhasil

Skenario: Pengguna gratis tidak bisa memilih WhatsApp
  Diberikan pengguna yang memilih paket gratis berada di layar pemilihan kanal
  Ketika layar ditampilkan
  Maka WhatsApp terlihat dalam keadaan terkunci dengan tawaran trial
  Dan hanya Telegram yang bisa dicentang

Skenario: Minimal satu kanal wajib dipilih
  Diberikan pengguna berada di layar pemilihan kanal tanpa mencentang apa pun
  Ketika dia menekan "Lanjut"
  Maka onboarding tidak berlanjut
  Dan pengguna diberi tahu bahwa satsy butuh minimal satu kanal

Skenario: Pengguna trial memilih WhatsApp saja
  Diberikan pengguna trial mencentang WhatsApp tanpa Telegram
  Ketika onboarding selesai
  Maka hanya kanal whatsapp yang ditautkan
  Dan onboarding tidak memaksa menautkan Telegram

Skenario: Pengguna WhatsApp-saja diberi tahu lewat email saat nomornya terblokir
  Diberikan pengguna yang hanya menautkan WhatsApp
  Ketika nomor pool yang melayaninya ditandai banned
  Maka pemberitahuan berisi nomor baru dikirim ke email terverifikasinya
  Dan status ditampilkan di dashboard
  Dan tidak ada pesan yang dikirim dari nomor pool mana pun ke pengguna itu

Skenario: Telegram tertaut lewat deep link tanpa mengetik kode
  Diberikan pengguna menyelesaikan onboarding web
  Ketika dia menekan "Buka satsy di Telegram" dan bot menerima /start dengan token
  Maka channel_links berisi kanal telegram untuk akun itu
  Dan pengguna tidak diminta mengetik kode apa pun

Skenario: /start dari akun tak dikenal ditolak
  Diberikan akun Telegram yang tidak tertaut ke akun satsy mana pun
  Ketika akun itu mengirim "/start" tanpa token yang sah
  Maka satsy membalas dengan ajakan mendaftar di web
  Dan tidak ada akun yang dibuat
  Dan tidak ada pesan berikutnya dari akun itu yang diproses

Skenario: Token penautan kedaluwarsa
  Diberikan token deep link dibuat 31 menit yang lalu
  Ketika pengguna membuka tautan itu
  Maka penautan ditolak dan pengguna diarahkan meminta tautan baru dari web

Skenario: Paket gratis tidak bisa menautkan WhatsApp
  Diberikan pengguna paket gratis
  Ketika dia meminta penautan WhatsApp dari web maupun Telegram
  Maka permintaan ditolak dengan tawaran memulai trial

Skenario: Penautan WhatsApp dimulai oleh pengguna
  Diberikan pengguna Pro, Max, atau trial meminta penautan WhatsApp
  Ketika satsy memberikan nomor dan kode tautan
  Maka satsy tidak mengirim pesan apa pun ke nomor pengguna sebelum pengguna mengirim lebih dulu

Skenario: Konfirmasi penautan sampai ke semua kanal
  Diberikan pengguna memulai penautan WhatsApp dari dashboard web
  Ketika penautan berhasil
  Maka konfirmasi dikirim ke WhatsApp dan ke Telegram

Skenario: Satu identitas kanal tidak bisa dipakai dua akun
  Diberikan nomor WhatsApp sudah tertaut ke akun A
  Ketika kode tautan akun B dikirim dari nomor yang sama
  Maka penautan ditolak dengan penjelasan
  Dan akun A tidak terpengaruh
```

## 6. Data

Tabel yang terlibat: `users`, `channel_links`, `user_preferences`, `audit_log`.

**Trial tidak membuat baris `subscriptions`.** Tabel itu mensyaratkan `gateway` dan `price_idr`, dan trial tidak punya keduanya — tidak ada uang, tidak ada order di gateway. Trial hidup sepenuhnya di `users.plan = 'trial'` dengan `users.plan_expires_at`. Baris `subscriptions` pertama baru muncul saat pembayaran pertama benar-benar terjadi.

Perubahan pada `users`:

```sql
ALTER TABLE users ADD COLUMN google_sub     TEXT UNIQUE NOT NULL;  -- subject id dari Google
ALTER TABLE users ADD COLUMN email          TEXT NOT NULL;         -- dari Google, terverifikasi
ALTER TABLE users ADD COLUMN timezone       TEXT NOT NULL DEFAULT 'Asia/Jakarta';  -- IANA
ALTER TABLE users ADD COLUMN trial_used_at  TIMESTAMPTZ;           -- null = belum pernah trial
```

`google_sub` adalah kunci identitas, bukan `email` — alamat email di Google bisa berubah, `sub` tidak.

Token penautan kanal:

```sql
CREATE TABLE channel_link_codes (
  code           TEXT PRIMARY KEY,         -- lnk_XXXX (deep link) atau SATSY-XXXX (WhatsApp)
  user_id        UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_channel TEXT NOT NULL,            -- 'telegram' | 'whatsapp'
  wa_number_id   UUID REFERENCES wa_numbers(id),   -- nomor pool yang ditugaskan
  expires_at     TIMESTAMPTZ NOT NULL,     -- 30 menit (telegram), 15 menit (whatsapp)
  used_at        TIMESTAMPTZ,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

Kode WhatsApp dibuat dari alfabet tanpa karakter ambigu (tanpa `0`, `O`, `1`, `I`) karena akan diketik ulang manusia. Token deep link Telegram tidak diketik manusia, jadi boleh memakai alfabet penuh dan lebih panjang.

Survei onboarding masuk ke `user_preferences`:

```sql
ALTER TABLE user_preferences ADD COLUMN needs TEXT[] NOT NULL DEFAULT '{}';
-- Nilai: reminders, tasks, notes, files. Persona memakai kolom persona yang sudah ada.
```

Migrasi `OnboardingNeeds1759000000000` menambah kolom tanpa menimpa persona akun lama. Kolom survei lama tetap dipertahankan untuk kompatibilitas data; formulir baru tidak menulisnya.

## 7. Edge case

| Kasus | Penanganan |
|-------|------------|
| Akun Google yang sama masuk dua kali | Idempoten lewat `google_sub`. Masuk ke akun yang sudah ada, tidak membuat akun baru. |
| Pengguna menolak izin Google di tengah OAuth | Kembali ke halaman depan dengan pesan netral, tanpa akun setengah jadi |
| Zona waktu browser tidak masuk akal (VPN) | Tetap disimpan. Bisa dikoreksi di Pengaturan; ini satu-satunya kasus zona waktu salah. |
| Pengguna menutup tab di tengah onboarding | Akun sudah ada. Kunjungan berikutnya melanjutkan dari langkah yang belum selesai, tidak mengulang dari awal. |
| Deep link Telegram dibuka di perangkat tanpa Telegram | Halaman antara menawarkan menyalin token dan membuka Telegram di perangkat lain |
| Akun Telegram sudah tertaut ke akun satsy lain | Tolak dengan penjelasan; jangan pindahkan diam-diam |
| `/start` dikirim berulang oleh akun tak dikenal | Balas maksimum sekali per jam per akun Telegram; sisanya diabaikan tanpa balasan |
| Nomor WhatsApp yang belum tertaut mengirim pesan | Tidak dibalas sama sekali. Nomor bot adalah nomor HP asli, jadi pesan salah kirim tidak boleh dijawab. Hanya kode tautan (`SATSY-XXXX`) yang diproses. |
| WhatsApp baru saja tertaut | Setelah pesan sambutan, kirim satu pesan terpisah yang menyarankan menyimpan nomor ini di kontak sebagai "satsy", supaya pengingat tidak datang dari nomor tanpa nama. Setelah itu, kirim kartu kontak (vCard) nomor bot bernama "satsy" lewat WAHA `/api/sendContactVcard`, supaya tinggal tap Simpan. Kalau nomor bot tidak diketahui, kartu dilewati dan hanya teks yang terkirim. Telegram tidak mendapat keduanya. |
| Trial habis saat WhatsApp sedang aktif | Kanal WhatsApp dinonaktifkan, pengguna diberi tahu lewat Telegram, data percakapan tetap utuh |
| Pengguna paket gratis mengirim lampiran atau voice note | Tolak sebelum media diunduh, sebut jenis inputnya, tawarkan trial ([F02](F02-smart-capture.md#ketersediaan-per-paket)) |
| Pengguna memilih WhatsApp saja lalu nomornya terblokir | Pemberitahuan lewat email terverifikasi dan status di dashboard, berisi nomor baru dan ajakan mengirim pesan duluan. Tidak pernah dengan menghubungi dari nomor pool lain. |
| Pengguna trial memilih dua kanal tapi berhenti sebelum menautkan WhatsApp | Telegram sudah aktif, produk tetap jalan. Tawaran WhatsApp muncul lagi sekali setelah 3 hari. |
| Trial habis untuk pengguna WhatsApp-saja | Turun ke gratis berarti kehilangan satu-satunya kanal. Peringatan H-3 di WhatsApp dan email, dengan tawaran menautkan Telegram supaya akun tetap terpakai. |
| Nomor pool WhatsApp penuh atau sedang tidak sehat | Tunda penautan, beri tahu pengguna, coba lagi otomatis. Jangan berikan kode yang tidak akan bekerja. |

## 8. Metrik

| Metrik | Target |
|--------|--------|
| Kunjungan → akun dibuat | ≥ 35% |
| Akun dibuat → onboarding selesai | ≥ 80% |
| Survei dijawab (tidak dilewati) | ≥ 60% |
| Memilih trial dibanding gratis | ≥ 40% |
| Memilih Max langsung di onboarding | tidak ditargetkan — Max ada di layar ini untuk menempatkan harga Pro, bukan untuk dijual di hari pertama |
| Onboarding selesai → minimal satu kanal tertaut | ≥ 85% |
| Pengguna trial menautkan dua kanal | ≥ 50% |
| Waktu kanal pertama tertaut → capture pertama berhasil | p50 < 60 detik |
| Trial → berbayar | ≥ 25% |
| Keberhasilan penautan WhatsApp | ≥ 90% dari yang memulai |

**Corong sampai capture pertama** kini terpecah jadi beberapa langkah, jadi angka tunggal "60 detik sejak `/start`" tidak lagi mengukur hal yang sama — yang diukur sekarang adalah tiap sambungan corong, karena di situlah kebocoran akan terlihat.

## 9. Ketergantungan

Membutuhkan [F02](F02-smart-capture.md) (capture pertama), [F03](F03-pengingat.md) (hasil capture pertama), [F09](F09-persona-dan-preferensi.md) (konsumen jawaban survei), [F10](F10-dashboard-web.md) (halaman onboarding dan pengaturan kanal), [F11](F11-langganan-dan-pembayaran.md) (trial dan penurunan paket), [F12](F12-ketahanan-kanal-whatsapp.md) (penugasan nomor pool).
