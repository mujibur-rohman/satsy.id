# F13 — Grup & Paket Bareng

Fase 2 · Versi 0.2 · 2026-09-07 · **Status: ditunda**

> **Paket Bareng ditunda ke fase berikutnya.** Kemampuan yang jadi alasan utamanya — satsy sebagai anggota grup — sekarang jadi pembeda paket **Max** (Rp49.000/bulan, [F11](F11-langganan-dan-pembayaran.md#2-paket)), untuk satu pelanggan yang dapat mengaktifkan grup Telegram lebih dulu. WhatsApp menunggu pengujian terpisah. Menjual dua paket yang sama-sama menjanjikan "satsy di grup" hanya membuat halaman harga sulit dibaca.
>
> Dokumen ini **tidak dihapus**. Rancangan privasi grup di §4, prinsip pembatasan kuota grup di §4.5, dan temuan bahwa biaya AI tidak punya skala ekonomi per kepala tetap berlaku — dan yang pertama justru **wajib dipakai sekarang**, karena Max membawa satsy ke grup dengan persoalan persetujuan orang ketiga yang persis sama. Yang ditunda adalah **paket multi-pengguna Rp79.000-nya**, bukan rancangan grupnya.
>
> Harga, margin, dan angka kuota di dokumen ini belum direkonsiliasi dengan struktur harga baru dan tidak boleh dipakai untuk keputusan sampai paket ini dihidupkan lagi.

> Rancangan yang berlaku untuk kemampuan grup **Max** ada di [F13a](F13a-grup-max.md). Angka kuota dan alur paket Bareng di bawah ini bukan aturan Max.

## 1. Masalah

Sebagian besar hal yang perlu diingat bukan urusan satu orang. Pasangan yang berbagi tagihan, tiga teman yang mengurus trip, dua rekan yang pegang klien yang sama — mereka sudah punya grup chat, dan di situlah hal-hal itu disebut lalu hilang.

satsy sudah hidup di aplikasi chat yang mereka buka. Masuk ke grup adalah perluasan yang wajar, bukan fitur baru yang harus diajarkan.

Dua hal yang membuat ini tidak sesederhana kelihatannya:

**Biaya tidak bisa dibagi.** Berbeda dari SaaS pada umumnya di mana pengguna tambahan nyaris gratis, di sini setiap giliran AI berbiaya penuh. Tiga pengguna berbiaya ~Rp48.000/bulan apa pun harga paketnya ([05](../05-unit-economics.md#10-paket-bareng)). Ruang diskon karena itu sempit, dan paket ini dijual sebagai **satu tagihan dan ruang bersama**, bukan sebagai paket hemat.

**Grup berisi orang yang tidak pernah menyetujui apa pun.** Grup 12 orang dengan 3 pelanggan berarti 9 orang yang datanya akan lewat sistem kita. Ini yang paling menentukan bentuk desainnya.

## 2. User story

> Sebagai **pasangan yang berbagi tagihan**, kami ingin **menyebut "@satsy ingetin bayar listrik tanggal 20" di grup kami**, supaya **kami berdua diingatkan, bukan hanya satu orang yang harus meneruskan**.

> Sebagai **orang yang mengajak dua teman**, saya ingin **membayar sekali untuk bertiga**, supaya **tidak ada urusan patungan tiap bulan**.

> Sebagai **anggota grup yang belum pakai satsy**, saya ingin **bisa mencobanya langsung di grup**, supaya **saya tahu ini berguna sebelum mendaftar**.

> Sebagai **anggota grup yang tidak tertarik**, saya ingin **satsy tidak membaca obrolan saya**, supaya **kehadirannya tidak berarti semua percakapan kami dikirim ke suatu tempat**.

## 3. Cakupan

**Termasuk:** satsy sebagai anggota grup Telegram, paket Bareng untuk maksimum 3 pengguna, item milik grup, kuota grup, pemberitahuan transparansi saat bergabung, layanan untuk anggota grup non-pelanggan.

**Tidak termasuk:** grup WhatsApp (lihat §4.7), lebih dari 3 pelanggan per paket, hierarki peran di luar pemilik dan anggota, grup di dalam grup.

## 4. Perilaku

### 4.1 Aturan yang menentukan segalanya: satsy hanya mendengar saat dipanggil

satsy **tidak membaca pesan grup**. Ia hanya memproses pesan yang menyebut namanya (`@satsy ...`) atau yang membalas pesannya sendiri. Segala hal lain tidak dibaca, tidak dikirim ke model, tidak disimpan.

Ini bukan pilihan kenyamanan, ini yang membuat fitur ini mungkin sama sekali:

- **Privasi.** Tanpa aturan ini, setiap obrolan 9 orang non-pelanggan ikut diproses tanpa dasar apa pun ([06](../06-privasi-keamanan-pdp.md#3-dasar-pemrosesan)). Dengan aturan ini, seseorang yang mengetik `@satsy` melakukan tindakan aktif dan sadar — itu dasar yang bisa dipertanggungjawabkan.
- **Biaya.** Grup aktif bisa berisi ratusan pesan sehari. Memproses semuanya akan menghancurkan unit economics dalam hitungan hari.

Di Telegram ini didukung platform: **privacy mode bot dibiarkan menyala** (bawaan), sehingga bot hanya menerima command dan pesan yang menyebutnya. Aturannya ditegakkan di sisi Telegram, bukan hanya di kode kita — dan itu jauh lebih kuat sebagai jaminan.

### 4.2 Saat satsy masuk grup

Pesan pertama, sekali, tidak diulang:

```
satsy: Halo semua. Aku satsy, asisten yang dipasang sama Rina.

       Aku cuma baca pesan yang manggil aku — ketik @satsy terus
       maunya apa. Obrolan kalian yang lain nggak aku baca sama
       sekali.

       Coba: @satsy ingetin bayar listrik tanggal 20

       Yang bikin item di sini bisa dilihat semua anggota grup.
```

Kalimat "obrolan kalian yang lain nggak aku baca" bukan basa-basi — itu pemberitahuan yang menjadi bagian dari dasar pemrosesan. Ia harus akurat, dan karena itu tidak boleh ada satu pun jalur kode yang membacanya diam-diam.

### 4.3 Siapa yang dilayani

**Semua anggota grup**, bukan hanya ketiga pelanggan. Anggota yang belum pakai satsy tetap dilayani, dan kuotanya dibebankan ke paket pemilik grup.

Alasannya akuisisi: grup adalah satu-satunya tempat orang bisa merasakan satsy tanpa mendaftar lebih dulu, dan itu jalur masuk paling murah yang kita punya. Setelah beberapa kali dipakai, satsy menawarkan mendaftar — sekali, tidak berulang.

Konsekuensinya biaya harus dijaga keras (§4.5).

### 4.4 Item milik grup

Item yang dibuat lewat grup adalah **milik grup**, bukan milik orang yang mengetiknya:

- Terlihat oleh ketiga pelanggan di dashboard, dengan penanda grup asalnya.
- Pengingatnya dikirim ke **grup**, bukan ke chat pribadi masing-masing. Grup yang memintanya, grup yang diingatkan.
- Anggota non-pelanggan yang membuat item tidak memilikinya dan tidak bisa melihatnya di luar grup. Kalau dia mendaftar kemudian, item lama tidak ikut pindah — ini disebutkan saat penawaran mendaftar supaya tidak jadi kejutan.

Item pribadi tetap terpisah sepenuhnya. Tidak ada yang bocor dari chat pribadi ke grup, atau sebaliknya.

### 4.5 Kuota dan degradasi

| Batas | Nilai | Alasan |
|-------|-------|--------|
| Giliran AI grup | 150/bulan | Di atas itu margin paket turun di bawah 28% ([05](../05-unit-economics.md#10-paket-bareng)) |
| Giliran per anggota non-pelanggan | 5/hari | Mencegah satu orang iseng menguras kuota grup |
| Grup per paket | 3 | Pemilik boleh memasang satsy di beberapa grup |
| Pelanggan per paket | 3 | Termasuk pemilik |

Saat kuota grup habis, satsy **tidak mati** — ia kembali melayani hanya ketiga pelanggan sampai bulan berikutnya:

```
satsy: Kuota grup bulan ini udah habis. Aku masih jalan buat Rina,
       Budi, sama Sari — yang lain nanti bulan depan ya.
```

Degradasi ke lingkaran inti lebih baik daripada mati total, dan lebih jujur daripada diam-diam melambat.

### 4.6 Paket Bareng

| Paket | Harga | Isi |
|-------|-------|-----|
| **Bareng** | **Rp79.000/bln** | Seluruh isi Pro untuk 3 pengguna, plus satsy di maksimum 3 grup dan 150 giliran grup/bulan |

Rp26.333 per orang — hemat 9% dari harga satuan. **Diskon yang tipis itu disengaja dan harus dikomunikasikan jujur:** biaya AI melekat per kepala dan tidak bisa dibagi, jadi paket ini dijual sebagai satu tagihan dan ruang bersama, bukan sebagai paket hemat. Memasarkannya sebagai "hemat bertiga" akan mengecewakan orang yang menghitung.

Pemilik paket yang membayar dan mengundang. Undangan lewat tautan, anggota tetap masuk lewat akun Google masing-masing ([F01](F01-onboarding-dan-kanal.md#41-pendaftaran-web)); tidak ada akun bersama dan tidak ada kredensial yang dibagi.

Paket tahunan mengikuti pola diskon Pro (28%) di **Rp679.000/tahun**, tapi angka itu **belum diuji terhadap margin** dan ditandai di [05](../05-unit-economics.md#11-yang-harus-diverifikasi-untuk-paket-bareng).

### 4.7 Grup WhatsApp — belum

Fitur ini **hanya Telegram** di rilis pertama. Alasannya bukan kemalasan:

- Telegram punya privacy mode bot yang ditegakkan platform. WhatsApp lewat WAHA tidak punya padanannya, jadi aturan "hanya baca saat dipanggil" harus ditegakkan sepenuhnya di kode kita — jaminan yang jauh lebih lemah untuk klaim privasi yang kita buat di §4.2.
- Nomor pool yang aktif di grup ramai menaikkan volume dan pola perilaku yang persis dipantau untuk pemblokiran ([F12](F12-ketahanan-kanal-whatsapp.md)). Anggaran 500 pesan/hari per nomor dihitung untuk chat berdua, bukan grup.

Perlu diuji terpisah sebelum dijanjikan. Sampai itu, paket Bareng tetap memberi WhatsApp untuk **chat pribadi** ketiga pelanggan — yang tidak berubah.

## 5. Kriteria penerimaan

```gherkin
Skenario: satsy tidak membaca pesan yang tidak memanggilnya
  Diberikan satsy adalah anggota grup dengan 12 orang
  Ketika anggota grup bertukar 50 pesan tanpa menyebut @satsy
  Maka tidak ada satu pun pesan yang dikirim ke model
  Dan tidak ada isi pesan yang disimpan
  Dan tidak ada giliran AI yang tercatat di kuota grup

Skenario: Pemberitahuan transparansi dikirim sekali saat bergabung
  Ketika satsy ditambahkan ke sebuah grup
  Maka satsy mengirim satu pesan perkenalan yang menyatakan ia hanya membaca pesan yang memanggilnya
  Dan pesan itu tidak diulang pada kesempatan berikutnya

Skenario: Anggota non-pelanggan dilayani dan kuotanya dibebankan ke paket
  Diberikan anggota grup yang belum punya akun satsy
  Ketika dia mengetik "@satsy ingetin rapat besok jam 10"
  Maka pengingat dibuat sebagai item milik grup
  Dan satu giliran dipotong dari kuota grup pemilik paket

Skenario: Batas harian per anggota non-pelanggan
  Diberikan anggota non-pelanggan sudah memakai 5 giliran hari ini
  Ketika dia memanggil satsy lagi
  Maka satsy menolak halus dan menyebut batasnya
  Dan kuota grup tidak berkurang

Skenario: Kuota grup habis menurunkan layanan, bukan mematikannya
  Diberikan kuota grup bulan ini sudah terpakai 150 giliran
  Ketika anggota non-pelanggan memanggil satsy
  Maka satsy menjelaskan kuota habis
  Dan ketika salah satu dari tiga pelanggan memanggil satsy
  Maka permintaannya tetap dilayani

Skenario: Pengingat grup dikirim ke grup, bukan ke chat pribadi
  Diberikan item milik grup dengan due_at pukul 09:00
  Ketika waktunya tiba
  Maka pengingat dikirim ke grup itu
  Dan tidak dikirim ke chat pribadi anggota mana pun

Skenario: Item pribadi tidak bocor ke grup
  Diberikan pengguna punya item pribadi
  Ketika dia bertanya "@satsy tugas apa aja" di dalam grup
  Maka hanya item milik grup itu yang ditampilkan
  Dan tidak ada item pribadinya yang disebut

Skenario: Paket Bareng menerima maksimum tiga pelanggan
  Diberikan paket Bareng sudah berisi tiga pengguna
  Ketika pemilik mengundang orang keempat
  Maka undangan ditolak dengan penjelasan

Skenario: Anggota keluar dari paket kehilangan akses, bukan datanya
  Diberikan pengguna adalah anggota paket Bareng
  Ketika pemilik mengeluarkannya
  Maka akunnya turun ke paket gratis
  Dan item pribadinya tetap utuh
  Dan item milik grup tetap di grup

Skenario: satsy dikeluarkan dari grup
  Ketika satsy dikeluarkan dari sebuah grup
  Maka item milik grup itu tetap tersimpan dan terlihat di dashboard pemilik
  Dan pengingat yang terjadwal untuk grup itu dibatalkan
  Dan tidak ada pesan perpisahan yang dikirim
```

## 6. Data

```sql
CREATE TABLE groups (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  channel           TEXT NOT NULL,          -- 'telegram' (whatsapp belum, lihat §4.7)
  channel_group_id  TEXT NOT NULL,          -- id grup dari platform
  title             TEXT,
  joined_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  left_at           TIMESTAMPTZ,
  UNIQUE (channel, channel_group_id)
);

-- keanggotaan paket Bareng (maks 3, termasuk pemilik)
CREATE TABLE plan_members (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  member_user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  invited_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  accepted_at       TIMESTAMPTZ,
  removed_at        TIMESTAMPTZ,
  UNIQUE (owner_user_id, member_user_id)
);
```

Perubahan pada `items`:

```sql
ALTER TABLE items ADD COLUMN group_id UUID REFERENCES groups(id);  -- NULL = item pribadi
```

`group_id` menggantikan `user_id` sebagai penentu keterlihatan saat terisi. Item grup tetap mencatat `user_id` pembuatnya untuk jejak audit, tapi kepemilikannya ada di grup.

**Anggota grup non-pelanggan tidak dibuatkan baris di `users`.** Yang disimpan hanya nama tampilan dan id kanal mereka pada item yang mereka buat — cukup untuk menampilkan "dibuat oleh Andi", tidak lebih. Membuat akun bayangan untuk orang yang tidak pernah mendaftar adalah pengumpulan data yang tidak punya dasar.

Kuota grup dilacak di `usage_counters` dengan dimensi `group_id`.

## 7. Edge case

| Kasus | Penanganan |
|-------|------------|
| satsy ditambahkan ke grup oleh pengguna paket Pro (bukan Bareng) | Tolak halus dengan tawaran upgrade; keluar dari grup setelah menjelaskan |
| Grup berisi 200 orang | Tetap dilayani dengan kuota dan batas harian yang sama. Batas per-anggota yang menahannya, bukan ukuran grup. |
| Dua anggota memanggil satsy bersamaan | Diproses berurutan; balasan menyebut siapa yang diminta jawab |
| Anggota non-pelanggan mengunggah lampiran di grup | Ditolak — lampiran adalah fitur akun, bukan fitur grup |
| Pemilik paket menghapus akun | Grup ditinggalkan, item grup ikut terhapus bersama akun pemilik. Anggota diberi tahu sebelum penghapusan berjalan. |
| Anggota paket keluar sendiri | Slot terbuka, pemilik bisa mengundang pengganti |
| satsy ditambahkan ke grup yang sama dua kali | Idempoten lewat `UNIQUE (channel, channel_group_id)` |
| Grup diubah jadi supergrup (Telegram mengganti id-nya) | Petakan id lama ke baru saat migrasi terdeteksi; jangan buat baris grup baru |
| Pengingat grup jatuh tempo saat satsy sudah dikeluarkan | Dibatalkan diam-diam; jangan kirim ke grup yang sudah tidak dimasuki |

## 8. Metrik

| Metrik | Target |
|--------|--------|
| Pemakaian kuota grup | Dipantau; > 80% rata-rata berarti kuota atau harga perlu ditinjau |
| Anggota non-pelanggan yang mendaftar setelah memakai satsy di grup | ≥ 15% |
| Grup aktif per paket Bareng | ≥ 1,5 |
| Item grup per bulan per grup aktif | ≥ 10 — di bawah itu fitur ini tidak dipakai sungguhan |
| Paket Bareng dari seluruh pelanggan berbayar | Dipantau; menentukan dampaknya ke margin portofolio |
| Keluhan privasi terkait satsy di grup | 0 — kalau muncul, aturan §4.1 sedang dilanggar di suatu tempat |

## 9. Ketergantungan

Membutuhkan [F01](F01-onboarding-dan-kanal.md) (akun anggota), [F03](F03-pengingat.md) (pengingat grup), [F11](F11-langganan-dan-pembayaran.md) (paket Bareng dan penagihan), [F10](F10-dashboard-web.md) (tampilan item grup dan pengelolaan anggota).

Diblokir untuk WhatsApp oleh [F12](F12-ketahanan-kanal-whatsapp.md) sampai pengujian di §4.7 selesai.
