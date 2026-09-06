# Unit Economics

Versi 0.2 · 2026-09-04

## Asumsi

Semua angka di bawah bergantung pada asumsi ini. Ubah asumsinya, hitung ulang.

| Asumsi | Nilai | Catatan |
|--------|-------|---------|
| Kurs | Rp16.500/USD | Sesuaikan dengan kurs saat perhitungan diulang |
| Harga GPT-5.6 Sol | $4,00 / $20,00 per 1M token | Terverifikasi 2026-09-04. **Promosi sampai ≥21 Nov 2026** |
| Harga GPT-5.6 Terra | $2,00 / $12,00 per 1M token | Terverifikasi 2026-09-04 |
| Harga GPT-4o mini | $0,15 / $0,60 per 1M token | Terverifikasi 2026-09-04 |
| Cache read | 0,1× input (GPT-5.6) · 0,5× input (`gpt-4o-mini`) | Rasionya berbeda antar model |
| Cache write | 1,25× (GPT-5.6) · tidak ditagih terpisah (`gpt-4o-mini`) | |
| TTL cache | 30 menit (GPT-5.6) · 5–10 menit (model lama) | |
| Token penalaran | 60 (CRUD) · 250 (kompleks) di `effort: "low"` | **Tebakan.** Ditagih sebagai output |
| Biaya pesan Telegram | Rp0 | Bot API gratis |
| Biaya pesan WhatsApp | Rp0 | Konsekuensi memakai jalur tidak resmi lewat WAHA |
| Basis pengguna untuk alokasi infrastruktur | 1.000 pengguna berbayar | |

**Harga Sol adalah harga promosi.** Kalau ia kembali ke harga normal setelah 21 November 2026, seluruh bab ini harus dihitung ulang. Itu tanggal peninjauan, bukan catatan kaki.

## 1. Profil token per giliran

Dua bentuk giliran dengan biaya yang sangat berbeda.

**Giliran CRUD** — "ingetin besok jam 9 meeting sama Budi", "udah selesai", "tunda 1 jam". Mayoritas lalu lintas.

| Komponen | Token |
|----------|-------|
| Prefix ter-cache (tools + instruksi + riwayat) | 3.200 (cache read) |
| Input tidak ter-cache (pesan + waktu sekarang) | 250 |
| Output | 80 |
| Token penalaran (kalau model penalaran) | 60 |

**Giliran kompleks** — tanya jawab memori, ringkas dokumen, penalaran multi-langkah.

| Komponen | Token |
|----------|-------|
| Prefix ter-cache | 3.200 (cache read) |
| Input tidak ter-cache (memori terambil + pesan) | 1.800 |
| Output | 350 |
| Token penalaran | 250 |

Rasio yang diasumsikan: **85% CRUD, 15% kompleks.**

Prefix 3.200 token berada di atas ambang cache 1.024 (GPT-5.6) dan 2.048 (model lama). Kalau prefix dipangkas di bawah ambang itu, caching berhenti bekerja sama sekali — lihat [04](04-desain-ai-agent.md#3-struktur-prompt--caching).

## 2. Biaya per giliran

| Model | Giliran CRUD | Giliran kompleks | Rata-rata tertimbang |
|-------|--------------|------------------|----------------------|
| Sol | Rp111 | Rp365 | **Rp149** |
| Terra | Rp60 | Rp203 | **Rp82** |
| 4o mini | Rp5 | Rp12 | **Rp6** |
| **Routing 4o mini (CRUD) + Sol (kompleks)** | Rp5 | Rp365 | **Rp59** |
| Routing 4o mini (CRUD) + Terra (kompleks) | Rp5 | Rp203 | **Rp35** |

**Temuan yang berlawanan dengan intuisi:** `gpt-4o-mini` luar biasa murah — Rp5 per giliran CRUD, seperlima biaya Haiku 4.5 di rencana Claude sebelumnya. Tapi penghematan itu hampir seluruhnya tertelan oleh giliran kompleks di Sol, yang berbiaya Rp365 melawan Rp141 untuk Sonnet 5. Hasil bersihnya: **routing 4o mini + Sol berbiaya Rp59/giliran, lebih mahal daripada rencana Haiku + Sonnet 5 yang berbiaya Rp46.**

Penyebabnya sama seperti sebelumnya: giliran kompleks mendominasi biaya meskipun hanya 15% volume. Mengganti model murah dengan yang lebih murah lagi hampir tidak menggerakkan apa pun; yang menentukan adalah harga model mahal.

Kesimpulannya: **kalau `gpt-5.6-terra` cukup baik untuk giliran kompleks, pakai itu.** Rp35/giliran menempatkan margin portofolio di 60%, di atas target 55% — sesuatu yang tidak dicapai oleh satu pun skenario di rencana Claude. Uji kualitas Terra adalah pekerjaan bernilai tertinggi sebelum peluncuran.

Angka-angka ini mengasumsikan caching prompt bekerja. Kalau caching rusak — dan kegagalannya senyap, tidak ada error — biaya prefix naik dari 0,1× ke 1,0×, yang menambah sekitar Rp190/giliran kompleks di Sol. Karena itu pemantauan `input_tokens_details.cached_tokens` masuk ke daftar alarm wajib di [02](02-arsitektur-teknis.md#7-observability).

## 3. Biaya AI percakapan per bulan

| Intensitas | Giliran/bln | Sol | Terra | **4o+Sol** | 4o+Terra |
|------------|-------------|-----|-------|------------|----------|
| Ringan (3/hari) | 90 | Rp13.449 | Rp7.345 | **Rp5.344** | Rp3.145 |
| Sedang (8/hari) | 240 | Rp35.864 | Rp19.587 | **Rp14.251** | Rp8.386 |
| Berat (20/hari) | 600 | Rp89.661 | Rp48.969 | **Rp35.628** | Rp20.965 |

## 4. Biaya pesan proaktif

Skenario anggaran maksimum: satu evening review dan satu nudge relevan per hari, hingga 60 pesan/bulan. Pemakaian aktual lebih rendah karena review opsional dan nudge harus lolos ambang kegunaan.

Prompt penyusun pesan proaktif identik untuk semua pengguna, jadi bagian itu ter-cache lintas pengguna. Hanya data agenda yang tidak ter-cache. Menyusun review singkat adalah pekerjaan memformat, bukan penalaran — `gpt-4o-mini` cukup.

| Model penyusun | Per pesan | Per bulan (60) |
|----------------|-----------|----------------|
| 4o mini | Rp8 | **Rp502** |
| Sol | Rp194 | Rp11.629 |

Ini perbaikan besar dari rencana Claude, yang menganggarkan Rp2.150/bulan untuk Haiku. Biaya proaktif praktis berhenti jadi pos yang berarti.

Untuk pesan yang isinya sederhana (nol sampai dua item), lewati LLM sepenuhnya dan pakai template. Penghematannya sekarang kecil, tapi ini tetap menghilangkan risiko pesan yang bertele-tele.

## 5. Biaya lain per pengguna Pro per bulan

| Komponen | Estimasi | Dasar |
|----------|----------|-------|
| Speech-to-text | Rp1.500 | ~30 voice note × 20 detik. **Perlu diverifikasi** — bergantung self-host vs API |
| Embedding | Rp100 | ~200 potongan × 300 token |
| Penyimpanan S3 | Rp150 | ~500 MB rata-rata. **Perlu dihitung ulang** — angka ini mengasumsikan egress gratis ala R2, sementara S3 menagihnya. Selama lampiran hanya dibaca oleh worker di region yang sama, egress-nya mendekati nol; yang mengubahnya adalah unduhan lewat dashboard ([F10](features/F10-dashboard-web.md)) |
| Infrastruktur (VPS, Redis, Postgres) | Rp1.500 | ~$90/bulan dibagi 1.000 pengguna |
| Lisensi WAHA Plus | Rp314 | $19/bulan untuk seluruh sistem, dibagi 1.000 pengguna. Turun terus seiring pertumbuhan karena harganya tetap, bukan per sesi. |
| HP & SIM pool WhatsApp | Rp750 | ~50 pengguna per nomor, 2 nomor per HP. Hampir linear terhadap jumlah pengguna, jadi tidak membaik dengan skala. Turun ke ~Rp400 kalau pesan proaktif dipindah ke Telegram. Rincian di [F12](features/F12-ketahanan-kanal-whatsapp.md#13-fondasi-fisik-perangkat--sim) |
| Payment gateway — QRIS Tripay | Rp953 | Rp750 + MDR 0,7% dari Rp29.000 |
| Payment gateway — Virtual Account Tripay | Rp4.250 | Biaya tetap per transaksi |

**Virtual Account menghabiskan hampir 15% dari harga langganan bulanan.** Untuk paket Rp29.000, arahkan pembayaran ke QRIS. VA baru lebih masuk akal untuk paket tahunan Rp249.000.

## 6. Laba rugi per pengguna Pro

Skenario: **Rp29.000/bulan, routing 4o mini + Sol, pembayaran QRIS.**

| | Ringan (90) | Sedang (240) | Berat (600) |
|---|---|---|---|
| Pendapatan | Rp29.000 | Rp29.000 | Rp29.000 |
| AI percakapan | (5.344) | (14.251) | (35.628) |
| AI proaktif | (502) | (502) | (502) |
| STT | (1.500) | (1.500) | (1.500) |
| Embedding + penyimpanan | (250) | (250) | (250) |
| Infrastruktur | (1.500) | (1.500) | (1.500) |
| Lisensi WAHA Plus | (314) | (314) | (314) |
| HP & SIM pool | (750) | (750) | (750) |
| Payment gateway | (953) | (953) | (953) |
| **Total biaya** | **(11.113)** | **(20.020)** | **(41.397)** |
| **Laba kotor** | **Rp17.887** | **Rp8.980** | **(Rp12.397)** |
| **Margin** | **62%** | **31%** | **-43%** |

### Titik impas

Biaya yang tidak bergantung pemakaian berjumlah **Rp5.769**. Sisanya, **Rp23.231**, adalah anggaran untuk AI percakapan.

Pada Rp59/giliran, itu berarti:

| Ambang | Giliran/bulan |
|--------|---------------|
| Margin 50% | 148 |
| Margin 25% | 271 |
| **Titik impas (margin 0%)** | **~394** |

**Setiap pengguna di atas ~394 giliran/bulan merugi dengan routing dasar.** Setelah batas wajar, routing harus berpindah ke model yang lebih hemat agar layanan tetap berjalan tanpa menambah kerugian.

### Portofolio campuran

Dengan komposisi 60% ringan / 30% sedang / 10% berat:

- Biaya rata-rata tertimbang: **Rp16.814**
- Laba kotor: **Rp12.186**
- **Margin kotor: 42%**

Ini di bawah target 55% di [01](01-spesifikasi-produk.md#10-metrik-keberhasilan). Empat cara menutup selisihnya:

1. **Pakai `gpt-5.6-terra` untuk giliran kompleks.** Rp35/giliran, margin campuran sekitar **57%** — melampaui target tanpa mengubah harga maupun batas pakai. Ini satu-satunya opsi yang memperbaiki margin tanpa menyentuh produk, dan karena itu yang harus diuji lebih dulu.
2. **Tegakkan batas wajar pakai 350 giliran/bulan.** Margin campuran naik ke sekitar **46%**. Batas ini lebih ketat daripada 400 di spesifikasi produk karena titik impasnya memang lebih rendah.
3. **Pindahkan pesan proaktif ke Telegram** untuk pengguna yang menautkan kedua kanal. Kapasitas per nomor naik dari ~50 ke ~95, biaya HP & SIM turun dari Rp750 ke ~Rp400, dan margin campuran naik ~1,2 poin. Ini juga menghilangkan pola pengiriman paling berisiko ([F12](features/F12-ketahanan-kanal-whatsapp.md#penjadwalan-pesan-proaktif-per-nomor)).
4. **Harga Rp39.000/bulan.** Margin campuran jadi sekitar 57%. Masih jauh di bawah Dola ($9,99 ≈ Rp165.000).

Rekomendasi: **uji kualitas Terra dulu.** Kalau lolos, margin selesai tanpa mengorbankan apa pun. Kalau tidak, kombinasikan batas 350 giliran dengan kesiapan menaikkan harga ke Rp39.000.

### Kalau Sol dipakai untuk semua giliran

| | Ringan | Sedang | Berat |
|---|---|---|---|
| Total biaya | Rp19.179 | Rp41.529 | Rp95.169 |
| Margin di Rp29.000 | 34% | -43% | -228% |

Portofolio campuran: biaya Rp33.483, **margin -15%**. Harga impas di margin 50% adalah **~Rp67.000/bulan**.

Sedikit lebih baik daripada Opus 5 di rencana lama (-19%), tapi kesimpulannya sama: model kelas atas di semua giliran menuntut posisi produk yang berbeda.

## 7. Biaya pengguna gratis

Paket gratis: Telegram saja, 20 capture/bulan (~40 giliran).

| Komponen | Biaya |
|----------|-------|
| AI percakapan (40 × Rp59) | Rp2.375 |
| Infrastruktur | Rp500 |
| **Total** | **Rp2.875/bulan** |

Pada konversi 8%, setiap pengguna berbayar "membawa" 12,5 pengguna gratis. Biaya akuisisi tidak langsung lewat paket gratis: **~Rp35.900 per pengguna berbayar** — sebelum biaya pemasaran apa pun.

Angka ini penting. Paket gratis bukan gratis, dan kalau konversi turun ke 4%, biayanya berlipat jadi Rp71.900 per pembayar dan langsung menekan LTV/CAC ke bawah ambang sehat. Batas paket gratis harus ditegakkan ketat, dan konversi adalah metrik yang harus dipantau mingguan sejak beta.

Kalau giliran kompleks dipindah ke Terra, biaya pengguna gratis turun ke ~Rp2.000/bulan dan beban akuisisi tidak langsung turun ke ~Rp25.000 — perbaikan yang sama besarnya dengan efeknya pada margin.

## 8. LTV dan CAC

| Metrik | Nilai |
|--------|-------|
| ARPU | Rp29.000/bulan |
| Margin kotor | 45% |
| Kontribusi per bulan | Rp12.936 |
| Churn bulanan asumsi | 8% (retensi tahunan ~37%) |
| Umur rata-rata | 12,5 bulan |
| **LTV** | **~Rp161.700** |
| **CAC maksimum (LTV/CAC = 3)** | **~Rp53.900** |

Dikurangi biaya paket gratis Rp37.100, sisa anggaran untuk pemasaran berbayar hanya **~Rp16.800 per pengguna berbayar** — lebih sempit daripada Rp22.800 di rencana Claude. Ini menegaskan bahwa akuisisi harus bertumpu pada saluran organik dan referral, dan menaikkan taruhan pada uji Terra.

**Sensitivitas terhadap churn** — ini variabel paling menentukan:

| Churn bulanan | Umur | LTV | CAC maks |
|---------------|------|-----|----------|
| 5% | 20 bulan | Rp258.700 | Rp86.200 |
| 8% | 12,5 bulan | Rp161.700 | Rp53.900 |
| 12% | 8,3 bulan | Rp107.800 | Rp35.900 |
| 15% | 6,7 bulan | Rp86.200 | Rp28.700 |

Selisih antara churn 5% dan 15% adalah selisih antara bisnis yang bisa membeli pertumbuhan dan bisnis yang tidak bisa. Inilah alasan proaktivitas ditempatkan sebagai fitur inti fase 1, bukan penyempurnaan fase 2.

## 9. Pembanding: kalau memakai WhatsApp API resmi

Untuk menegaskan mengapa keputusan kanal begitu menentukan. Setelah 1 Oktober 2026, setiap balasan bot berbiaya ~Rp396 (utility Rp356,65 + PPN 11%).

| Intensitas | Balasan/bln | Biaya pesan | Ditambah biaya AI (4o+Sol) | Total | Margin di Rp29.000 |
|------------|-------------|-------------|----------------------------|-------|--------------------|
| Ringan | 90 | Rp35.640 | Rp5.344 | Rp40.984 | **-41%** |
| Sedang | 240 | Rp95.040 | Rp14.251 | Rp109.291 | **-277%** |
| Berat | 600 | Rp237.600 | Rp35.628 | Rp273.228 | **-842%** |

Ditambah 60 pesan proaktif per bulan: **+Rp23.760/bulan per pengguna**, yang sendirian sudah melampaui harga langganan.

Dengan API resmi, pengguna intensitas sedang berbiaya total sekitar **Rp137.000/bulan**, sehingga harga impas ada di angka itu dan harga pada margin 50% sekitar **Rp274.000/bulan**. Ini menjelaskan dua hal sekaligus: mengapa model Rp19.000 milik Memoris akan tertekan berat, dan mengapa asisten proaktif praktis mustahil dibangun di atas WhatsApp resmi untuk pasar konsumen Indonesia.

Perhatikan bahwa mengganti provider AI tidak menggeser kesimpulan ini sedikit pun. Biaya pesan mendominasi dua digit lipat; pilihan model adalah pembulatan.

## 10. Yang harus diverifikasi sebelum angka ini dipakai untuk keputusan

1. **Jumlah token penalaran.** 60 (CRUD) dan 250 (kompleks) adalah tebakan, dan ditagih sebagai token output — di Sol itu $20/1M. Tebakan yang meleset 2× menggeser margin portofolio beberapa poin. Ini asumsi baru yang tidak ada di model Claude, dan yang paling rapuh.
2. **Kualitas `gpt-5.6-terra` untuk giliran kompleks.** Menentukan apakah margin 45% atau 60%. Uji dengan paling bernilai.
3. **Biaya STT.** Rp1.500 adalah estimasi kasar. Ukur dengan voice note bahasa Indonesia yang sebenarnya.
3b. **Biaya baca foto.** Belum masuk hitungan sama sekali. Satu foto struk lewat `gpt-4o-mini` berbiaya token gambar plus token teks yang keluar; sampai diukur, batas 30 foto/bulan di paket gratis adalah tebakan pengaman, bukan angka yang dihitung dari margin.
4. **Rasio CRUD vs kompleks.** 85/15 adalah tebakan. Ukur dari lalu lintas beta. Sensitivitasnya naik dibanding rencana Claude karena jurang biaya antara model murah dan mahal jauh lebih lebar (Rp5 vs Rp365, rasio 73×).
5. **Distribusi intensitas.** Komposisi 60/30/10 adalah tebakan. Bisa jadi ekornya jauh lebih berat.
6. **Tingkat cache hit yang nyata.** Model biaya ini runtuh kalau caching tidak bekerja seperti dirancang. TTL 30 menit seharusnya membuat cache hit lebih tinggi daripada asumsi Claude 5 menit — kalau terbukti, ada ruang perbaikan yang belum dihitung di sini.
7. **Jumlah token prefix yang sebenarnya.** 3.200 token adalah target desain, bukan ukuran. Harus tetap di atas 2.048 supaya `gpt-4o-mini` ikut ter-cache.
8. **Harga Sol setelah 21 November 2026.** Promosi. Kalau naik, hitung ulang seluruh dokumen.
9. **Churn.** Semua angka LTV bergantung pada ini, dan tidak ada yang tahu sebelum ada 3 bulan data.
10. **Anggaran pesan per nomor WhatsApp.** Batas 500/hari dan 40/jam adalah angka konservatif dari laporan praktisi, bukan angka resmi.
11. **Rata-rata pesan keluar per pengguna per hari.** 8,2 diturunkan dari komposisi 60/30/10 yang juga masih tebakan.

## 11. Paket bareng

Paket **Bareng**: Rp79.000/bulan untuk 3 pengguna, plus satsy di maksimum 3 grup Telegram ([F13](features/F13-grup-dan-paket-bareng.md)).

**Temuan yang menentukan harganya: paket ini hampir tidak punya skala ekonomi.** Pada SaaS umumnya pengguna tambahan nyaris gratis, sehingga paket keluarga bisa didiskon besar. Di sini biaya didominasi giliran AI, yang melekat per kepala dan tidak bisa dibagi. Yang benar-benar hemat hanya biaya gateway, sekitar Rp1.500 untuk bertiga.

| Komponen | 3 pengguna |
|----------|------------|
| AI percakapan (portofolio 60/30/10) | Rp33.132 |
| AI proaktif, STT, embedding, penyimpanan, infrastruktur, WAHA, HP & SIM | Rp15.001 |
| Payment gateway (sekali, bukan tiga kali) | Rp1.303 |
| **Total tanpa pemakaian grup** | **Rp49.436** |

| Harga | Per orang | Hemat vs satuan | Margin |
|-------|-----------|-----------------|--------|
| Rp59.000 | Rp19.667 | 32% | 16% |
| Rp69.000 | Rp23.000 | 21% | 28% |
| **Rp79.000** | **Rp26.333** | **9%** | **37%** |
| Rp89.000 | Rp29.667 | −2% | 44% |

**Rp79.000 dipilih** karena mempertahankan margin mendekati paket individu (45%) sambil tetap memberi diskon yang bisa dinyatakan jujur. Diskon 9% itu tipis, dan cara menjualnya harus mengikuti: **satu tagihan dan ruang bersama**, bukan paket hemat. Memasarkannya sebagai "hemat bertiga" akan mengecewakan orang yang menghitung sendiri.

### Kuota grup

Anggota grup non-pelanggan ikut dilayani, dan kuotanya dibebankan ke paket. Ini biaya akuisisi yang disengaja — grup adalah satu-satunya tempat orang mencoba satsy tanpa mendaftar — tapi harus dibatasi keras.

| Kuota grup/bulan | Biaya total | Margin di Rp79.000 |
|------------------|-------------|--------------------|
| 0 | Rp48.686 | 38% |
| 100 | Rp54.624 | 31% |
| **150** | **Rp57.593** | **27%** |
| 200 | Rp60.562 | 23% |
| 400 | Rp72.438 | 8% |

**150 giliran grup/bulan** adalah batas yang dipakai. Di atas itu paket ini mulai menarik turun margin portofolio alih-alih menopangnya. Ditambah batas 5 giliran/hari per anggota non-pelanggan, supaya satu orang tidak menghabiskan kuota bersama.

Saat kuota habis, layanan turun ke ketiga pelanggan saja — bukan mati. Rinciannya di [F13](features/F13-grup-dan-paket-bareng.md#45-kuota-dan-degradasi).

## 12. Yang harus diverifikasi untuk paket bareng

1. **Harga tahunan.** Rp679.000 mengikuti pola diskon 28% milik Pro, tapi belum diuji terhadap margin. Diskon tahunan di atas paket yang marginnya sudah 39% bisa menekannya di bawah ambang sehat — hitung sebelum ditawarkan.
2. **Pemakaian grup yang sebenarnya.** 150 giliran/bulan adalah plafon anggaran, bukan perkiraan pemakaian. Kalau grup nyata memakai jauh lebih sedikit, kuotanya bisa dilonggarkan sebagai alat pemasaran; kalau mentok tiap bulan, harganya yang salah.
3. **Berapa banyak giliran grup yang melayani lebih dari satu orang sekaligus.** Kalau sebagian giliran menjawab pertanyaan yang relevan untuk bertiga, ada penghematan nyata yang belum dihitung di sini — pada penghematan 20%, margin di Rp79.000 naik dari 39% ke 47%.
4. **Konversi anggota grup non-pelanggan.** Target 15% di [F13](features/F13-grup-dan-paket-bareng.md#8-metrik) adalah tebakan. Ini yang menentukan apakah kuota grup adalah biaya akuisisi atau kebocoran.
5. **Proporsi paket Bareng dari basis pelanggan.** Margin 39% berada di bawah rata-rata portofolio 45%. Kalau paket ini jadi mayoritas, target margin keseluruhan harus dihitung ulang.
