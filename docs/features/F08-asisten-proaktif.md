# F08 — Asisten Proaktif

Fase 1 · Versi 0.1 · 2026-09-04

**Ini jiwa produknya.** Semua fitur lain ada di produk pesaing. Yang ini tidak, dan tidak bisa mereka salin tanpa mengganti kanal.

## 1. Masalah

Data industri 2026: 77% pengguna aktif harian baru hilang di hari ketiga; aplikasi AI kehilangan pelanggan berbayar 30% lebih cepat dari aplikasi non-AI. Penyebab yang paling konsisten disebut: efek "wow" memudar karena produk tidak pernah menyatu ke rutinitas harian.

Aplikasi yang menunggu dibuka akan dilupakan. Aplikasi yang menyapa duluan punya kesempatan jadi kebiasaan.

Sekaligus, ini fitur yang paling mudah merusak produk. Notifikasi yang tidak berguna lebih buruk daripada tidak ada notifikasi — ia mengubah asisten jadi sumber gangguan, dan pengguna akan mematikannya atau memblokir bot sekalian. Karena itu sebagian besar dokumen ini membahas **kapan tidak mengirim**.

## 2. Kenapa ini mungkin secara ekonomi

Di WhatsApp Business API resmi, setiap pesan proaktif berbiaya ~Rp396 setelah 1 Oktober 2026. Maksimum satu review dan satu nudge sehari = Rp23.760/bulan per pengguna, sendirian sudah melampaui harga langganan Rp29.000.

Dengan Telegram Bot API dan WhatsApp tidak resmi lewat WAHA, biaya pesannya Rp0. Yang tersisa hanya biaya menyusun pesan, dengan estimasi maksimum Rp502/bulan ([05](../05-unit-economics.md#4-biaya-pesan-proaktif)).

Ini bukan keunggulan fitur, ini keunggulan struktural. Memoris terikat WhatsApp API resmi; menyalin proaktivitas berarti menambah biaya yang menghancurkan model bisnis mereka.

## 3. User story

> Sebagai **pengguna**, saya ingin **meninjau apa yang selesai dan masih tertunda di akhir hari**, supaya **saya tahu apa yang perlu dilanjutkan besok**.

> Sebagai **pengguna yang lupa hal-hal kecil**, saya ingin **ditagih tentang hal yang saya sendiri sudah lupa**, supaya **daftar saya tidak jadi kuburan**.

> Sebagai **pengguna yang sedang sibuk**, saya ingin **bisa mengecilkan volume satsy tanpa mematikannya sepenuhnya**, supaya **saya tidak harus memilih antara diganggu atau kehilangan manfaatnya**.

## 4. Dua jenis pesan proaktif

| Jenis | Waktu | Frekuensi | Isi |
|-------|-------|-----------|-----|
| **Evening review** | Default 21:00 | Harian, opsional | Apa yang selesai, apa yang bergeser ke besok, satu pertanyaan ringan |
| **Nudge** | Kapan saja di luar jam tenang | Maksimum 1/hari | Satu hal spesifik: tugas mandek, pola terdeteksi, jatuh tempo mendekat |

### 4.1 Evening review

```
satsy: Hari ini kelar 3 dari 5. Sisanya aku geser ke besok.

       Ada yang mau dicatat sebelum tutup hari?
```

Evening review menjalankan fungsi kedua yang tidak terlihat: ia adalah **titik capture**. Pertanyaan penutup sering menghasilkan capture, dan capture di malam hari adalah prediktor retensi yang kuat.

### 4.2 Nudge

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
  1,0  isinya berubah sejak pesan terakhir
  0,5  isinya sama persis dengan pesan sebelumnya

responsivitas_pengguna:
  1,2  pengguna membalas > 40% pesan proaktif 14 hari terakhir
  1,0  membalas 15–40%
  0,6  membalas < 15%

penalti_kelelahan:
  0,15 per pesan proaktif dalam 24 jam terakhir
```

Ambang kirim normal: **0,5**. Intensitas minim memakai ambang **0,8**, rajin **0,35**; semua tetap tunduk pada batasan keras.

Konsekuensi yang disengaja: **pengguna yang tidak pernah membalas akan menerima makin sedikit pesan, sampai akhirnya hanya menerima yang benar-benar penting.** satsy menyerah pelan-pelan alih-alih terus mengetuk pintu. Ini kebalikan dari cara kebanyakan aplikasi menangani pengguna yang tidak responsif, dan justru itu yang menjaga tingkat opt-out tetap rendah.

Setiap keputusan — termasuk keputusan **tidak** mengirim — dicatat di `proactive_log` dengan skornya. Tanpa data ini, ambang tidak bisa disetel berdasarkan bukti.

## 6. Batasan keras

Aturan yang berlaku tanpa peduli skor:

| Batasan | Nilai |
|---------|-------|
| Jam tenang | Default 22:00–06:00, bisa diatur. Tidak ada pengecualian. |
| Maksimum pesan proaktif per hari | 2 (1 review + 1 nudge) |
| Maksimum nudge per hari | 1 |
| Akhir pekan | Mati secara default, bisa dinyalakan |
| Pengguna belum menyetujui | Nol pesan proaktif |
| Pengguna tidak aktif > 14 hari | Berhenti total. Kirim **satu** pesan "aku pause dulu ya, bilang aja kalau mau aktif lagi", lalu diam. |

Baris terakhir tidak intuitif tapi penting: mengirim pesan harian ke orang yang sudah pergi bukan mengembalikan mereka, itu mengubah bot jadi spam dan memicu pemblokiran — yang di WhatsApp non-resmi juga membahayakan nomor pool ([F12](F12-ketahanan-kanal-whatsapp.md)).

## 7. Kontrol pengguna

Harus bisa diakses dengan bahasa alami, bukan hanya perintah:

| Yang dikatakan pengguna | Efek |
|-------------------------|------|
| "jangan ganggu dulu" | Jeda 7 hari |
| "kurangin notifnya" | `proactive_intensity` turun satu tingkat |
| "matiin evening review" | Evening review mati; nudge mengikuti intensitas yang dipilih |
| `/proaktif off` | Semua proaktif mati, persetujuan ditarik, tercatat di `audit_log` |

Tiga tingkat intensitas:

| Tingkat | Isi |
|---------|-----|
| `minim` | Hanya nudge mendesak dengan skor minimal 0,8 |
| `normal` | Nudge sesuai ambang 0,5 |
| `rajin` | Ditambah evening review dan ambang nudge lebih rendah (0,35) |

## 8. Kriteria penerimaan

```gherkin
Skenario: Evening review terkirim ketika diaktifkan dan isinya relevan
  Diberikan pengguna mengaktifkan evening review pukul 21:00 di Asia/Jakarta
  Dan ada tugas selesai atau berubah hari ini
  Ketika jadwal review tiba dan skor lolos ambang
  Maka review dikirim dan tercatat di proactive_log

Skenario: Hari kosong tidak menghasilkan review
  Diberikan tidak ada aktivitas atau perubahan yang relevan
  Ketika jadwal review tiba
  Maka tidak ada pesan yang dikirim
  Dan proactive_log mencatat skip_reason = below_threshold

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
  Diberikan pesan hari ini akan berisi item yang identik dengan pesan sebelumnya
  Ketika skor dihitung
  Maka bobot kesegaran bernilai 0,5
  Dan pesan kemungkinan besar tidak lolos ambang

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

Skenario: Review memakai kanal yang tersedia
  Diberikan primary_channel = whatsapp dan sesi WhatsApp terputus
  Ketika review jatuh waktunya
  Maka review dikirim lewat Telegram
  Dan tidak dikirim ganda ketika WhatsApp pulih

```

## 9. Data

`proactive_log` mencatat setiap keputusan. `user_preferences` menyimpan kontrol. `messages.proactive_kind` menandai pesan keluar untuk pengukuran.

Kolom `proactive_log.led_to_action` diisi kalau dalam 2 jam setelah pesan terkirim, pengguna menyelesaikan atau mengubah item yang disebut di pesan itu. Ini metrik yang menjawab pertanyaan sebenarnya: apakah proaktivitas mengubah perilaku, bukan sekadar dibaca.

## 10. Penjadwalan

Scheduler Worker mengevaluasi jadwal evening review per zona waktu pengguna. Review hanya dijadwalkan ketika diaktifkan; nudge dipicu oleh kandidat yang relevan, maksimal satu per hari.

**Waktu kirim disebar, tidak serentak.** Jadwal review diberi pergeseran ±25 menit yang stabil per `user_id`, lalu diperiksa kembali terhadap jam tenang. Antrean per nomor membatasi laju kirim agar pesan proaktif tidak menumpuk ([F12](F12-ketahanan-kanal-whatsapp.md#penjadwalan-pesan-proaktif-per-nomor)).

**Pesan proaktif diutamakan lewat Telegram** kalau pengguna menautkan kedua kanal, meskipun kanal utamanya WhatsApp. WhatsApp disimpan untuk percakapan reaktif.

Perubahan `timezone` atau `evening_review_at` menjadwalkan ulang review pengguna itu. Untuk isi sederhana, pakai template; LLM hanya diperlukan ketika perangkuman memberi nilai tambah.

## 11. Metrik

| Metrik | Target | Kenapa |
|--------|--------|--------|
| Nudge yang menghasilkan tindakan | ≥ 15% | Apakah proaktivitas mengubah perilaku |
| Tingkat opt-out proaktif | ≤ 10% | Ambang terlalu rendah kalau angka ini naik |
| Pengguna yang menurunkan intensitas | ≤ 15% | Sinyal awal sebelum opt-out |
| Selisih D7 retention: proaktif aktif vs mati | ≥ 15 poin | **Ini yang membuktikan atau membantah seluruh strategi produk** |

Baris terakhir adalah eksperimen yang harus dijalankan sejak beta tertutup. Kalau pengguna dengan proaktif aktif tidak bertahan lebih baik secara signifikan dibanding yang mematikannya, hipotesis inti satsy salah dan strateginya harus diperiksa ulang sebelum menambah fitur apa pun.

## 12. Edge case

| Kasus | Penanganan |
|-------|------------|
| Pengguna bepergian melewati zona waktu | Review mengikuti `users.timezone`; perubahan menjadwalkan ulang |
| Scheduler mati saat jam review | Review yang lewat lebih dari 2 jam tidak dikirim susulan; jam tenang tetap berlaku |
| Pengguna membalas review 6 jam kemudian | Diproses normal sebagai pesan biasa dengan konteks review |
| Pengguna memblokir bot | Deteksi kegagalan kirim, hentikan semua proaktif, tandai kanal tidak aktif |
| Beberapa nudge relevan bersamaan | Pilih skor tertinggi, sisanya dievaluasi ulang besok |

## 13. Ketergantungan

[F03](F03-pengingat.md), [F04](F04-tugas.md), [F06](F06-memori-dan-pencarian.md) untuk isi; Scheduler Worker dan Channel Gateway untuk pengiriman; [F01](F01-onboarding-dan-kanal.md) untuk persetujuan.
