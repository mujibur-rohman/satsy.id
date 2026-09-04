# F08 — Asisten Proaktif

Fase 1 · Versi 0.1 · 2026-09-04

**Ini jiwa produknya.** Semua fitur lain ada di produk pesaing. Yang ini tidak, dan tidak bisa mereka salin tanpa mengganti kanal.

## 1. Masalah

Data industri 2026: 77% pengguna aktif harian baru hilang di hari ketiga; aplikasi AI kehilangan pelanggan berbayar 30% lebih cepat dari aplikasi non-AI. Penyebab yang paling konsisten disebut: efek "wow" memudar karena produk tidak pernah menyatu ke rutinitas harian.

Aplikasi yang menunggu dibuka akan dilupakan. Aplikasi yang menyapa duluan punya kesempatan jadi kebiasaan.

Sekaligus, ini fitur yang paling mudah merusak produk. Notifikasi yang tidak berguna lebih buruk daripada tidak ada notifikasi — ia mengubah asisten jadi sumber gangguan, dan pengguna akan mematikannya atau memblokir bot sekalian. Karena itu sebagian besar dokumen ini membahas **kapan tidak mengirim**.

## 2. Kenapa ini mungkin secara ekonomi

Di WhatsApp Business API resmi, setiap pesan proaktif berbiaya ~Rp396 setelah 1 Oktober 2026. Dua pesan sehari = Rp23.760/bulan per pengguna, sendirian sudah melampaui harga langganan Rp29.000.

Dengan Telegram Bot API dan WhatsApp tidak resmi lewat WAHA, biaya pesannya Rp0. Yang tersisa hanya biaya menyusun brief, sekitar Rp2.150/bulan ([05](../05-unit-economics.md#4-biaya-pesan-proaktif)).

Ini bukan keunggulan fitur, ini keunggulan struktural. Memoris terikat WhatsApp API resmi; menyalin proaktivitas berarti menambah biaya yang menghancurkan model bisnis mereka.

## 3. User story

> Sebagai **pengguna**, saya ingin **tahu apa yang menunggu saya hari ini sebelum saya mulai bekerja**, supaya **saya tidak menemukan tenggat yang terlewat di sore hari**.

> Sebagai **pengguna yang lupa hal-hal kecil**, saya ingin **ditagih tentang hal yang saya sendiri sudah lupa**, supaya **daftar saya tidak jadi kuburan**.

> Sebagai **pengguna yang sedang sibuk**, saya ingin **bisa mengecilkan volume satsy tanpa mematikannya sepenuhnya**, supaya **saya tidak harus memilih antara diganggu atau kehilangan manfaatnya**.

## 4. Tiga jenis pesan proaktif

| Jenis | Waktu | Frekuensi | Isi |
|-------|-------|-----------|-----|
| **Morning brief** | Jam yang dipilih pengguna, default 07:00 | Harian | Agenda hari ini, jatuh tempo dekat, satu tugas yang paling perlu digerakkan |
| **Evening review** | Default 21:00 | Harian, opsional | Apa yang selesai, apa yang bergeser ke besok, satu pertanyaan ringan |
| **Nudge** | Kapan saja di luar jam tenang | Maksimum 1/hari | Satu hal spesifik: tugas mandek, pola terdeteksi, jatuh tempo mendekat |

### 4.1 Morning brief

```
satsy: Pagi. Hari ini:

       • 10:00 — Meeting tim mingguan
       • 15:00 — Kirim invoice klien B

       Tagihan Indihome jatuh tempo lusa, Rp385.000.

       "Revisi proposal klien A" udah 5 hari nggak gerak — hari ini?

       [ Kerjain hari ini ]  [ Nanti aja ]
```

Aturan penyusunan:
- **Maksimum satu nudge di dalam brief.** Brief yang berisi lima teguran adalah daftar keluhan, bukan bantuan.
- Urutan tetap: agenda hari ini → jatuh tempo dekat → satu tugas mandek.
- Panjang maksimum 6 baris isi.
- Tanpa sapaan panjang, tanpa motivasi, tanpa emoji kecuali persona pengguna memintanya.
- Selalu ada satu tindakan yang bisa diambil dengan satu ketukan.

### 4.2 Evening review

```
satsy: Hari ini kelar 3 dari 5. Sisanya aku geser ke besok.

       Ada yang mau dicatat sebelum tutup hari?
```

Evening review menjalankan fungsi kedua yang tidak terlihat: ia adalah **titik capture**. Pertanyaan penutup sering menghasilkan capture, dan capture di malam hari adalah prediktor retensi yang kuat.

### 4.3 Nudge

Nudge selalu tentang **satu hal**, dan selalu punya alasan yang bisa dinyatakan:

```
satsy: Kontrak vendor catering habis 2 minggu lagi. Perlu diperpanjang?

       [ Bikin task ]  [ Udah diurus ]  [ Nggak perlu ]
```

Sumber nudge:

| Pemicu | Contoh |
|--------|--------|
| Tugas mandek melewati ambang | Lihat [F04](F04-tugas.md#43-deteksi-tugas-mandek) |
| Jatuh tempo mendekat | Tagihan H-2, kontrak H-14 |
| Pola snooze | Item ditunda 3 kali berturut-turut |
| Pola kebiasaan | "Tiap Rabu tugas olahraga selalu digeser — mau pindah ke Kamis?" |
| Memori yang jadi relevan lagi | Ulang tahun, perpanjangan, jadwal berkala yang tercatat di catatan |

## 5. Ambang kegunaan

**Ini mekanisme paling penting di seluruh fitur.** Setiap kandidat pesan proaktif diberi skor sebelum dikirim, dan yang tidak lolos ambang dibuang secara diam-diam.

```
skor = (nilai_isi × bobot_kesegaran × responsivitas_pengguna) − penalti_kelelahan

nilai_isi:
  1,0  ada acara hari ini atau jatuh tempo dalam 3 hari
  0,7  ada tugas mandek melewati ambang prioritasnya
  0,4  hanya tugas biasa tanpa urgensi
  0,1  tidak ada apa-apa

bobot_kesegaran:
  1,0  isinya berubah sejak brief terakhir
  0,5  isinya sama persis dengan brief kemarin

responsivitas_pengguna:
  1,2  pengguna membalas > 40% pesan proaktif 14 hari terakhir
  1,0  membalas 15–40%
  0,6  membalas < 15%

penalti_kelelahan:
  0,15 per pesan proaktif dalam 24 jam terakhir
```

Ambang kirim: **0,5**.

Konsekuensi yang disengaja: **pengguna yang tidak pernah membalas akan menerima makin sedikit pesan, sampai akhirnya hanya menerima yang benar-benar penting.** satsy menyerah pelan-pelan alih-alih terus mengetuk pintu. Ini kebalikan dari cara kebanyakan aplikasi menangani pengguna yang tidak responsif, dan justru itu yang menjaga tingkat opt-out tetap rendah.

Setiap keputusan — termasuk keputusan **tidak** mengirim — dicatat di `proactive_log` dengan skornya. Tanpa data ini, ambang tidak bisa disetel berdasarkan bukti.

## 6. Batasan keras

Aturan yang berlaku tanpa peduli skor:

| Batasan | Nilai |
|---------|-------|
| Jam tenang | Default 22:00–06:00, bisa diatur. Tidak ada pengecualian. |
| Maksimum pesan proaktif per hari | 3 (brief + review + 1 nudge) |
| Maksimum nudge per hari | 1 |
| Akhir pekan | Mati secara default, bisa dinyalakan |
| Pengguna belum menyetujui | Nol pesan proaktif |
| Pengguna tidak aktif > 14 hari | Berhenti total. Kirim **satu** pesan "aku pause dulu ya, bilang aja kalau mau aktif lagi", lalu diam. |

Baris terakhir tidak intuitif tapi penting: mengirim brief harian ke orang yang sudah pergi bukan mengembalikan mereka, itu mengubah bot jadi spam dan memicu pemblokiran — yang di WhatsApp non-resmi juga membahayakan nomor pool ([F12](F12-ketahanan-kanal-whatsapp.md)).

## 7. Kontrol pengguna

Harus bisa diakses dengan bahasa alami, bukan hanya perintah:

| Yang dikatakan pengguna | Efek |
|-------------------------|------|
| "jangan ganggu dulu" | Jeda 7 hari |
| "kurangin notifnya" | `proactive_intensity` turun satu tingkat |
| "briefnya jam 6 aja" | `morning_brief_at` = 06:00 |
| "matiin evening review" | Evening review mati, morning brief tetap |
| `/proaktif off` | Semua proaktif mati, persetujuan ditarik, tercatat di `audit_log` |

Tiga tingkat intensitas:

| Tingkat | Isi |
|---------|-----|
| `minim` | Hanya morning brief, hanya pada hari yang ada agenda atau jatuh tempo |
| `normal` | Morning brief harian, nudge sesuai ambang |
| `rajin` | Ditambah evening review dan ambang nudge lebih rendah (0,35) |

## 8. Kriteria penerimaan

```gherkin
Skenario: Morning brief terkirim pada jam yang dipilih
  Diberikan pengguna dengan morning_brief_at = 07:00 dan timezone Asia/Jakarta
  Ketika waktu setempat mencapai 07:00
  Maka brief terkirim dalam waktu kurang dari 5 menit
  Dan tercatat di proactive_log dengan was_sent = true

Skenario: Hari kosong tidak menghasilkan brief
  Diberikan pengguna tidak punya acara, jatuh tempo, maupun tugas mandek hari ini
  Ketika waktu brief tiba
  Maka tidak ada pesan yang dikirim
  Dan proactive_log mencatat was_sent = false dengan skip_reason = below_threshold

Skenario: Jam tenang dihormati mutlak
  Diberikan jam tenang pengguna 22:00–06:00
  Ketika ada kandidat nudge berskor 0,95 pada pukul 23:00
  Maka pesan tidak dikirim
  Dan dijadwalkan ulang ke jam aktif berikutnya kalau masih relevan

Skenario: Batas satu nudge per hari
  Diberikan satu nudge sudah terkirim hari ini
  Ketika kandidat nudge kedua muncul dengan skor tinggi
  Maka pesan tidak dikirim
  Dan skip_reason bernilai rate_limited

Skenario: Pengguna tidak responsif menerima makin sedikit
  Diberikan pengguna membalas kurang dari 15% pesan proaktif dalam 14 hari terakhir
  Ketika skor kandidat dihitung
  Maka pengali responsivitas bernilai 0,6
  Dan pesan berkategori nilai_isi 0,7 atau lebih rendah tidak lolos ambang

Skenario: Isi yang sama persis tidak diulang
  Diberikan brief hari ini akan berisi item yang identik dengan brief kemarin
  Ketika skor dihitung
  Maka bobot kesegaran bernilai 0,5
  Dan brief kemungkinan besar tidak lolos ambang

Skenario: Berhenti untuk pengguna yang menghilang
  Diberikan pengguna tidak mengirim pesan apa pun selama 14 hari
  Ketika evaluasi proaktif berjalan
  Maka satsy mengirim satu pesan jeda
  Dan setelah itu tidak mengirim apa pun sampai pengguna kembali

Skenario: Penarikan persetujuan langsung berlaku
  Ketika pengguna mengirim "/proaktif off"
  Maka proactive_enabled menjadi false segera
  Dan audit_log mencatat consent_change
  Dan tidak ada pesan proaktif terkirim setelahnya

Skenario: Brief memakai kanal utama dengan cadangan
  Diberikan primary_channel = whatsapp dan sesi WhatsApp terputus
  Ketika brief jatuh waktunya
  Maka brief dikirim lewat Telegram
  Dan tidak dikirim ganda ketika WhatsApp pulih

Skenario: Maksimum satu nudge di dalam brief
  Diberikan pengguna punya 6 tugas mandek
  Ketika brief disusun
  Maka hanya satu tugas mandek yang disebut
  Dan brief tidak melebihi 6 baris isi
```

## 9. Data

`proactive_log` mencatat setiap keputusan. `user_preferences` menyimpan kontrol. `messages.proactive_kind` menandai pesan keluar untuk pengukuran.

Kolom `proactive_log.led_to_action` diisi kalau dalam 2 jam setelah pesan terkirim, pengguna menyelesaikan atau mengubah item yang disebut di pesan itu. Ini metrik yang menjawab pertanyaan sebenarnya: apakah proaktivitas mengubah perilaku, bukan sekadar dibaca.

## 10. Penjadwalan

Scheduler Worker bangun tiap 15 menit dan memproses zona waktu yang jam briefnya jatuh di jendela itu. Dengan tiga zona waktu Indonesia dan jam brief yang bisa diatur pengguna, ini menghasilkan beberapa gelombang per pagi.

**Waktu kirim disebar, tidak serentak.** Tiap pengguna mendapat pergeseran acak ±25 menit dari jam yang dia pilih, dihitung sekali dari `user_id` sehingga tetap sama tiap hari — briefnya tidak terasa datang di jam acak, tapi 50 pengguna pada satu nomor WhatsApp tidak lagi menerima pesan dalam lima menit yang sama. Alasannya bukan estetika: ledakan pesan serentak berstruktur mirip adalah pola yang paling cepat memicu pembatasan nomor ([F12](F12-ketahanan-kanal-whatsapp.md#ledakan-pagi-pola-paling-berbahaya-di-desain-satsy)).

**Pesan proaktif diutamakan lewat Telegram** kalau pengguna menautkan kedua kanal, meskipun kanal utamanya WhatsApp. WhatsApp disimpan untuk percakapan reaktif. Ini memangkas ~25% pesan keluar WhatsApp dan menaikkan kapasitas per nomor hampir dua kali lipat.

Perubahan `timezone` atau `morning_brief_at` menjadwalkan ulang pekerjaan pengguna itu.

Untuk brief yang isinya sederhana (nol sampai dua item), lewati LLM dan pakai template. Ini memangkas sebagian besar biaya proaktif dan sekaligus menghilangkan risiko brief yang bertele-tele — LLM yang diminta menyusun brief dari dua item cenderung menambah kalimat pengantar yang tidak diminta.

## 11. Metrik

| Metrik | Target | Kenapa |
|--------|--------|--------|
| Tingkat buka morning brief | ≥ 70% | Sinyal dasar bahwa pesannya dibaca |
| Tingkat balas morning brief | ≥ 25% | **Metrik bintang utara.** Membaca tidak cukup. |
| Nudge yang menghasilkan tindakan | ≥ 15% | Apakah proaktivitas mengubah perilaku |
| Tingkat opt-out proaktif | ≤ 10% | Ambang terlalu rendah kalau angka ini naik |
| Pengguna yang menurunkan intensitas | ≤ 15% | Sinyal awal sebelum opt-out |
| Selisih D7 retention: proaktif aktif vs mati | ≥ 15 poin | **Ini yang membuktikan atau membantah seluruh strategi produk** |

Baris terakhir adalah eksperimen yang harus dijalankan sejak beta tertutup. Kalau pengguna dengan proaktif aktif tidak bertahan lebih baik secara signifikan dibanding yang mematikannya, hipotesis inti satsy salah dan strateginya harus diperiksa ulang sebelum menambah fitur apa pun.

## 12. Edge case

| Kasus | Penanganan |
|-------|------------|
| Pengguna bepergian melewati zona waktu | Brief mengikuti `users.timezone`; perubahan menjadwalkan ulang |
| Pengguna punya 40 acara hari ini | Tampilkan 5 pertama dan hitung sisanya |
| Scheduler mati saat jam brief | Brief yang terlewat lebih dari 2 jam tidak dikirim susulan — brief pagi yang datang jam 11 lebih buruk daripada tidak ada |
| Pengguna membalas brief 6 jam kemudian | Diproses normal sebagai pesan biasa dengan konteks brief |
| Pengguna memblokir bot | Deteksi kegagalan kirim, hentikan semua proaktif, tandai kanal tidak aktif |
| Beberapa nudge relevan bersamaan | Pilih skor tertinggi, sisanya dievaluasi ulang besok |

## 13. Ketergantungan

[F03](F03-pengingat.md), [F04](F04-tugas.md), [F06](F06-memori-dan-pencarian.md) untuk isi; Scheduler Worker dan Channel Gateway untuk pengiriman; [F01](F01-onboarding-dan-kanal.md) untuk persetujuan.
