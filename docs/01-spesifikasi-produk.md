# Spesifikasi Produk — satsy.id

Versi 0.1 · 2026-09-04 · Status: rancangan, belum disetujui untuk implementasi

## 1. Ringkasan satu paragraf

satsy adalah asisten AI personal yang hidup di Telegram dan WhatsApp. Pengguna melempar apa saja ke dalam chat — teks, voice note, foto struk, PDF tagihan, link — dan satsy sendiri yang memutuskan itu perlu jadi pengingat, tugas, catatan, atau dokumen. Yang membedakannya dari pesaing: satsy tidak menunggu dipanggil. Ia menawarkan review singkat di akhir hari dan menindaklanjuti hal-hal relevan yang penggunanya sendiri sudah lupa.

## 2. Masalah

Orang produktif di Indonesia menyimpan hal penting di enam tempat sekaligus: chat ke diri sendiri di WhatsApp, screenshot di galeri, catatan di Notes, alarm di HP, email yang di-star, dan ingatan. Tidak ada satu pun yang mengingatkan mereka pada waktu yang tepat.

Aplikasi produktivitas yang ada menuntut disiplin: buka aplikasi, pilih kategori, isi form, set tanggal. Disiplin itu bertahan dua minggu. Setelah itu aplikasinya jadi kuburan.

Asisten AI berbasis chat menghilangkan friksi input, tapi hampir semuanya masih reaktif — mereka jadi kotak masuk yang lebih pintar, bukan asisten. Data industri mengonfirmasi hasilnya: 77% pengguna aktif harian baru hilang di hari ketiga.

## 3. Positioning

> **Memoris menjual tempat menyimpan. satsy menjual seseorang yang mengingatkan.**

Tagline kerja: **"Asisten yang inisiatif, bukan cuma nurut."**

Pernyataan positioning lengkap:

> Untuk **orang Indonesia yang sibuk dan lupa hal-hal kecil**, yang **capek mengelola enam tempat penyimpanan tanpa satu pun yang mengingatkan**, satsy adalah **asisten AI personal di WhatsApp dan Telegram** yang **menangkap apa pun tanpa format khusus dan memulai percakapan lebih dulu setiap hari**. Berbeda dari **Memoris dan asisten chat lain yang menunggu diperintah**, satsy **menyapa duluan, menagih yang tertunda, dan mengenali pola kebiasaan penggunanya**.

## 4. Pengguna sasaran

**Fokus 6 bulan pertama: individu produktif. Fitur tim secara eksplisit tidak dibangun.**

### Persona utama — "Rina, 29, Account Manager"
Jakarta, kerja di agency. Sehari 4–6 meeting, pegang 5 klien. Menyimpan hal penting dengan cara mengirim pesan ke dirinya sendiri di WhatsApp, lalu tenggelam. Pernah pakai Notion dua bulan lalu berhenti. Bayar Spotify dan Netflix tanpa berpikir; Rp29.000/bulan bukan angka yang perlu dipertimbangkan lama kalau produknya kepakai.
*Yang dia butuhkan:* tidak lupa follow-up klien, tidak kelewat tagihan, dan tidak perlu belajar aplikasi baru.

### Persona sekunder — "Dimas, 24, Freelance Developer"
Bandung, kerja remote untuk 3 klien. Jam kerja berantakan. Aktif di Telegram, terbiasa dengan bot. Sensitif terhadap privasi dan akan bertanya di mana datanya disimpan.
*Yang dia butuhkan:* menangkap ide dan tugas saat sedang fokus, tanpa keluar dari konteks.

### Bukan sasaran (fase 1)
Tim dan perusahaan. Pelajar SMA. Pengguna yang butuh integrasi ERP/akuntansi. Pasar luar Indonesia.

## 5. Prinsip produk

Lima aturan yang dipakai untuk memutuskan saat ada perdebatan fitur.

1. **Satsy yang mulai duluan.** Kalau sebuah fitur hanya bekerja ketika pengguna ingat untuk memakainya, fitur itu belum selesai.
2. **Nol format.** Pengguna tidak pernah diminta memilih kategori, mengisi form, atau menghafal perintah. Kalau AI-nya tidak yakin, ia menebak lalu menawarkan koreksi satu ketuk — bukan bertanya lebih dulu.
3. **Satu pesan, satu hasil.** Setiap balasan harus menyelesaikan sesuatu. Tidak ada balasan "baik, mau saya buatkan pengingat?" untuk pesan yang sudah jelas berisi pengingat.
4. **Diam itu fitur.** Pesan yang tidak berguna lebih merusak daripada tidak ada pesan. Setiap pesan keluar harus punya alasan yang pengguna sendiri yang membuatnya, dan pengguna bisa mengecilkan volume kapan saja.
5. **Data pengguna adalah titipan.** Tidak ada pelatihan model dengan data pengguna. Tidak ada pembacaan manual tanpa izin eksplisit. Ekspor dan hapus selalu tersedia.

## 6. Keputusan yang sudah dikunci

| Keputusan | Pilihan | Alasan |
|-----------|---------|--------|
| Posisi kompetitif | Head-on melawan Memoris | Mereka masih sangat awal, produknya reaktif, struktur biayanya akan tertekan Oktober 2026 |
| Wedge produk | Smart Capture (pintu masuk) | Menyerang aktivasi. **Separuhnya lowong:** wedge ini dulu berpasangan dengan asisten proaktif sebagai jawaban atas churn, dan sejak fitur itu dibatalkan belum ada penggantinya |
| Kanal | Telegram (Bot API resmi) + WhatsApp non-resmi lewat [WAHA](https://waha.devlike.pro/) Plus | Biaya pesan Rp0 di kedua kanal. Lewat API resmi, pengingat saja sudah melampaui harga langganan ([05](05-unit-economics.md#8-pembanding-kalau-memakai-whatsapp-api-resmi)) |
| Pengguna sasaran | Individu produktif, personal murni | Cakupan MVP terkecil, retensi paling bisa diukur |
| Fitur tim | Tidak dibangun di fase 1 | Menambah kompleksitas tanpa memperdalam nilai untuk mayoritas pengguna |
| Bahasa | Indonesia lebih dulu, campur kode Inggris didukung | Pasar sasaran |

**Catatan risiko yang diterima secara sadar:** memakai jalur tidak resmi melanggar Ketentuan Layanan Meta. WAHA adalah lapisan kemudahan operasional — pengelolaan sesi, multi-nomor, pemulihan koneksi — bukan pengurangan risiko; risiko blokir adalah fungsi dari perilaku sistem, bukan dari pustaka yang dipakai. Nomor bisa diblokir tanpa peringatan, dan ini risiko kontinuitas layanan untuk pengguna berbayar, bukan sekadar risiko teknis. Mitigasi teknis ada di [F12](features/F12-ketahanan-kanal-whatsapp.md); mitigasi produk adalah Telegram sebagai kanal cadangan yang selalu aktif. Jalur keluar kalau risikonya jadi tidak tertahankan: pindah ke WhatsApp Business API resmi dengan harga naik ke ~Rp99.000/bulan, atau dorong seluruh basis pengguna ke Telegram. Lapisan abstraksi kanal dirancang supaya perpindahan ini tidak membongkar bagian lain sistem.

## 7. Cakupan fitur

### Fase 1 — MVP (target: bisa dipakai orang asing tanpa dibimbing)

| ID | Fitur | Kenapa masuk MVP |
|----|-------|------------------|
| [F01](features/F01-onboarding-dan-kanal.md) | Onboarding & Penautan Kanal | Tanpa ini tidak ada produk |
| [F02](features/F02-smart-capture.md) | Smart Capture | Ini pintu masuknya. Nilai inti harus terasa di 60 detik pertama |
| [F03](features/F03-pengingat.md) | Pengingat | Pekerjaan utama yang paling sering |
| [F04](features/F04-tugas.md) | Tugas | Pasangan pengingat |
| [F06](features/F06-memori-dan-pencarian.md) | Memori & Pencarian | Yang membuat capture punya nilai jangka panjang |
| [F11](features/F11-langganan-dan-pembayaran.md) | Langganan & Pembayaran | Uji kemauan bayar sedini mungkin |
| [F12](features/F12-ketahanan-kanal-whatsapp.md) | Kanal WhatsApp (WAHA) & Ketahanannya | Konsekuensi wajib dari keputusan kanal tidak resmi |

### Fase 2 — Kelengkapan kompetitif

| ID | Fitur |
|----|-------|
| [F05](features/F05-kalender-acara.md) | Kalender & Acara + integrasi Google Calendar |
| [F07](features/F07-manajemen-file.md) | Manajemen File |
| [F09](features/F09-persona-dan-preferensi.md) | Persona & Preferensi |
| [F10](features/F10-dashboard-web.md) | Dashboard Web |
| [F13](features/F13-grup-dan-paket-bareng.md) | Grup & Paket Bareng |
| [F14](features/F14-pdf-tools.md) | PDF Tools lewat Chat — usulan fase 2 untuk operasi dasar dan paket dokumen; OCR, ekstraksi tabel, Word, dan formulir bertahap di fase 3 |

### Fase 3 — Perluasan (belum dispesifikasikan)

Catatan keuangan personal dari struk. Integrasi Gmail, Drive, Notion. Percakapan suara dua arah. Program referral. Ekspor dan otomasi.

### Secara eksplisit di luar cakupan

Fitur tim dan kolaborasi. Bot yang membalas pelanggan pengguna. Integrasi ERP atau akuntansi. Aplikasi mobile native. Pasar non-Indonesia.

## 8. Roadmap fase

Karena kapasitas tim belum ditentukan, roadmap ini dinyatakan dalam urutan dan ketergantungan, bukan tanggal. Estimasi durasi mengasumsikan **satu pengembang penuh waktu**; bagi dua kalau ada dua orang yang bisa paralel di backend dan frontend.

| Fase | Isi | Estimasi solo | Gerbang keluar |
|------|-----|---------------|----------------|
| **0. Fondasi** | Skema database, lapisan abstraksi kanal, adapter Telegram, agent loop dasar, satu tool (buat pengingat) | 1–2 minggu | Bisa bilang "ingetin besok jam 9 meeting" di Telegram dan notifikasinya datang |
| **1a. Inti** | F02 Smart Capture penuh, F03, F04, F06 | 3–4 minggu | 10 penguji internal memakai setiap hari selama seminggu tanpa dibimbing |
| **1b. Kanal & uang** | F01 penuh, F12, F11 | 2–3 minggu | Orang asing bisa daftar, tautkan WhatsApp, dan membayar tanpa bantuan |
| **1c. Beta tertutup** | 50–100 pengguna undangan, tanpa fitur baru | 3–4 minggu | D7 retention ≥ 40%, ada minimal 10 pembayar |
| **2. Kelengkapan** | F05, F07, F09, F10 | 4–6 minggu | Setara fitur Memoris |

Gerbang paling penting adalah **1c**. Kalau D7 retention di bawah 25%, yang gugur adalah hipotesis bahwa capture dan pengingat saja cukup menahan orang — dan itu harus diperiksa ulang sebelum menambah fitur apa pun.

## 9. Monetisasi

Ringkasannya di sini; perhitungan lengkap ada di [05-unit-economics.md](05-unit-economics.md).

| | **Gratis** | **Pro** | **Max** |
|---|---|---|---|
| Harga | Rp0 | **Rp29.000/bln** · Rp249.000/thn | **Rp49.000/bln** · Rp419.000/thn |
| Kanal | Telegram | Telegram + WhatsApp | Telegram + WhatsApp |
| Pengingat | 3/hari | tanpa batas | tanpa batas |
| Tugas | 3/hari | 15/hari | tanpa batas |
| Acara | 3/bulan kalender | 10/bulan kalender | tanpa batas |
| Sinkron Google Calendar | — | ✓ | ✓ |
| Catatan & memori | 5, permanen | 50, permanen | tanpa batas |
| Kontak | 3 | tanpa batas | tanpa batas |
| File | — | 15 GB | 35 GB |
| Voice note | — | ✓ | ✓ |
| satsy di grup | — | — | segera |
| Giliran AI/bulan (batas wajar) | 60 | 400 | 700 |

**Trial Pro** Rp0 selama 7 hari, sekali per akun Google, batas 150 giliran AI. Tidak berlanjut otomatis — QRIS tidak bisa menagih sendiri. **Promo peluncuran** Rp149.000/tahun untuk 500 pengguna pertama, harga dikunci selamanya. Rincian dan alasan tiap angka ada di [F11](features/F11-langganan-dan-pembayaran.md#2-paket).

Paket **Bareng** (Rp79.000/bln untuk 3 pengguna) ditunda ke fase berikutnya; kemampuan grup yang jadi alasan utamanya sekarang ada di Max ([F13](features/F13-grup-dan-paket-bareng.md)).

Alasan Rp29.000, bukan Rp19.000: Memoris memakai Rp19.000 sebagai promo peluncuran, bukan harga permanen. Bertarung di harga terhadap pesaing yang belum menemukan harganya sendiri adalah pertarungan yang tidak perlu. Rp29.000 masih di bawah ambang pertimbangan untuk persona sasaran, dan memberi ruang margin yang [05](05-unit-economics.md) tunjukkan memang dibutuhkan.

Alasan ada tingkat ketiga: batas Pro yang mengikat — 15 tugas/hari, 10 acara/bulan, 50 catatan — hanya terasa oleh pengguna yang sudah menjadikan satsy sistem utamanya. Untuk orang itu, Rp20.000 tambahan adalah harga menghilangkan seluruh sisa gesekan, dan mereka adalah pelanggan dengan churn paling rendah. Max menaikkan ARPU tanpa menyentuh harga masuk yang menentukan konversi.

Batas wajar pakai bukan pagar pemasaran melainkan titik impas: 400 giliran/bulan untuk Pro dan 700 untuk Max berada tepat di bawah ~402 dan ~715 giliran tempat margin menyentuh nol ([05](05-unit-economics.md#titik-impas)). Di atas batas, satsy tetap melayani dengan model yang lebih hemat dan memberi tahu pengguna sekali.

## 10. Metrik keberhasilan

### Metrik bintang utara
**Belum ditetapkan ulang.** Metrik sebelumnya — pengguna aktif harian yang membalas pesan proaktif — ikut gugur bersama fiturnya, dan penggantinya adalah keputusan produk, bukan sesuatu yang bisa disimpulkan dari kode.

Kandidat yang paling dekat semangatnya: **pengguna aktif harian yang menindaklanjuti pengingatnya** — selesai, ditunda, atau dijawab dalam sejam. Sama-sama mengukur tindakan, bukan sekadar kehadiran, dan sama-sama tidak bisa dipalsukan oleh notifikasi. Perlu dikonfirmasi sebelum dipakai.

### Metrik aktivasi
| Metrik | Target | Kenapa |
|--------|--------|--------|
| Waktu ke capture pertama yang berhasil | < 60 detik sejak /start | 21% pengguna hilang setelah satu sesi |
| Pengguna dengan ≥3 capture di hari pertama | ≥ 60% | Ambang di mana kebiasaan mulai terbentuk |
| Akurasi klasifikasi capture | ≥ 90% tanpa koreksi | Salah klasifikasi merusak kepercayaan lebih cepat dari apa pun |

### Metrik retensi
| Metrik | Target fase 1d | Pembanding industri |
|--------|----------------|---------------------|
| D1 retention | ≥ 60% | — |
| D7 retention | ≥ 40% | 23% (77% hilang di hari 3) |
| D30 retention | ≥ 25% | — |
| Retensi tahunan berbayar | ≥ 35% | 21,1% untuk aplikasi AI |

### Metrik bisnis
| Metrik | Target fase 1d |
|--------|----------------|
| Konversi gratis → berbayar | ≥ 8% |
| Biaya AI per pengguna berbayar aktif | ≤ Rp12.000/bulan |
| Margin kotor per pengguna Pro | ≥ 50% |

### Metrik kesehatan kanal
| Metrik | Target |
|--------|--------|
| Uptime sesi WhatsApp | ≥ 99% |
| Pemblokiran nomor per bulan | ≤ 1 dari pool |
| Waktu pemulihan setelah nomor diblokir | ≤ 15 menit |

## 11. Risiko utama

| Risiko | Dampak | Mitigasi |
|--------|--------|----------|
| Nomor WhatsApp diblokir Meta | Tinggi — pengguna berbayar kehilangan layanan | Pool nomor, warm-up, failover otomatis ke Telegram, [F12](features/F12-ketahanan-kanal-whatsapp.md) |
| Proaktivitas terasa mengganggu | Tinggi — merusak justru pembeda utamanya | Ambang kegunaan, kontrol volume, pemantauan opt-out sebagai metrik utama |
| Biaya AI melebihi harga langganan | Sedang | Routing model, caching agresif, batas wajar pakai, [05](05-unit-economics.md) |
| Memoris menyalin proaktivitas | Sedang | Mereka terikat WhatsApp API resmi; menyalin berarti menambah ~Rp36.000+/pengguna/bulan biaya pesan |
| Salah klasifikasi merusak kepercayaan | Sedang | Koreksi satu ketuk di setiap hasil capture, [F02](features/F02-smart-capture.md) |
| Insiden data pribadi | Tinggi — hukum dan reputasi | [06](06-privasi-keamanan-pdp.md) |

## 12. Pertanyaan yang masih terbuka

Hal-hal yang belum diputuskan dan perlu jawaban sebelum atau selama implementasi.

1. **Kapasitas tim dan target rilis.** Roadmap di atas dinyatakan dalam urutan; tanggal belum bisa ditetapkan.
2. **Nomor WhatsApp: satu bersama atau satu per pengguna?** Spec F12 mengasumsikan pool nomor bersama. Nomor khusus per pengguna jauh lebih tahan blokir tapi biayanya tidak masuk akal di harga Rp29.000.
3. **Model AI default.** [05](05-unit-economics.md) menyajikan angka untuk GPT-5.6 Sol, GPT-5.6 Terra, dan GPT-4o mini. Default saat ini adalah routing `gpt-4o-mini` + `gpt-5.6-sol` (margin campuran 45%); mengganti giliran kompleks ke `gpt-5.6-terra` menaikkannya ke 60%. Pilihan akhir bergantung pada uji kualitas Terra.
4. **Payment gateway.** Tripay dipilih untuk closed payment QRIS. Perpanjangan tetap dilakukan manual karena QRIS tidak menyimpan instrumen pembayaran.
5. **Hosting.** Kontainer WAHA butuh proses stateful berumur panjang, jadi tidak bisa serverless. Perlu memutuskan antara VPS Indonesia (latensi lebih baik, opsi lebih sedikit) atau Singapura. Ukuran instance ditentukan setelah konsumsi memori per sesi diukur di beta.
6. ~~**Apakah paket gratis termasuk WhatsApp?**~~ **Diputuskan:** tidak. Paket gratis hanya Telegram; WhatsApp tersedia di Pro dan selama trial 7 hari. Trial itulah yang menjawab keberatan lama — pengguna tetap bisa mencicipi WhatsApp tanpa membayar, tanpa membuka risiko blokir ke seluruh basis pengguna gratis.
