# F12 — Kanal WhatsApp (WAHA) & Ketahanannya

Fase 1 · Versi 0.2 · 2026-09-04

## 1. Konteks

satsy memakai WhatsApp lewat jalur tidak resmi, bukan WhatsApp Business API. Keputusan ini diambil sadar dan tercatat di [01](../01-spesifikasi-produk.md#6-keputusan-yang-sudah-dikunci): biaya pesan Rp0 adalah yang membuat asisten proaktif mungkin secara ekonomi di harga konsumen Indonesia. Perbandingan penuh dengan API resmi ada di bagian 10.

Implementasinya memakai **WAHA (WhatsApp HTTP API)** — server self-hosted berbasis Docker yang membungkus otomasi WhatsApp Web di belakang REST API dan webhook.

**WAHA tidak mengubah situasi ToS sama sekali.** Ini tetap otomasi WhatsApp Web, tetap melanggar Ketentuan Layanan Meta, dan nomor tetap bisa diblokir tanpa peringatan maupun banding. Yang WAHA berikan adalah pengelolaan sesi, pemulihan koneksi, dan multi-nomor yang sudah jadi — bukan pengurangan risiko. **Risiko blokir adalah fungsi dari perilaku sistem, bukan dari pustaka yang dipakai.** Karena itu bagian 5 tetap bagian terpenting di dokumen ini.

## 2. Tujuan

1. Satu nomor diblokir tidak boleh mematikan layanan bagi pengguna mana pun lebih dari 15 menit.
2. Pengguna tidak pernah kehilangan pesan, bahkan saat WhatsApp mati total.
3. Perpindahan ke WhatsApp Business API resmi harus mungkin dilakukan tanpa membongkar bagian lain sistem.
4. Perilaku sistem harus meminimalkan kemungkinan pemblokiran sejak awal.

## 3. WAHA

### 3.1 Edisi yang dibutuhkan

| Edisi | Harga | Sesi | Kirim media | Penyimpanan sesi |
|-------|-------|------|-------------|------------------|
| Core | Gratis, open source | **1** | **Tidak bisa** (terima media bisa sejak rilis 2024.10) | File saja |
| **Plus** | **~$19/bulan** | Tak terbatas | Bisa | File, PostgreSQL, MongoDB |
| PRO | ~$99/bulan | Tak terbatas | Bisa | File, PostgreSQL, MongoDB |

**satsy membutuhkan Plus, minimum.** Dua alasan yang mengikat:

1. **Pool nomor mustahil di Core** — Core dibatasi satu sesi, sementara seluruh strategi ketahanan di dokumen ini bertumpu pada beberapa nomor.
2. **satsy perlu mengirim media** — gambar QRIS saat pembayaran ([F11](F11-langganan-dan-pembayaran.md)), dan mengembalikan dokumen yang tersimpan ketika pengguna memintanya ([F07](F07-brankas-dokumen.md)).

Penyimpanan sesi ke PostgreSQL juga hanya ada di Plus, dan itu yang membuat bagian 7 mungkin.

PRO direkomendasikan oleh WAHA untuk 100+ sesi. Pada rasio ~50 pengguna per nomor, itu setara ~5.000 pengguna WhatsApp. Mulai dari Plus, dan tinjau ulang saat pool melewati ~60 nomor.

**Biaya lisensi praktis nol per pengguna.** $19/bulan ≈ Rp313.500 dibagi 1.000 pengguna = **~Rp314/pengguna/bulan**, dan angka itu turun terus seiring pertumbuhan karena harganya tetap, bukan per sesi.

Model lisensinya berbasis donasi: tidak ada pemeriksaan lisensi di dalam image Docker dan tidak ada tanggal kedaluwarsa pada instance yang sudah berjalan. Ada juga tier komunitas $5/bulan. Karena ketentuan tier pernah berubah — fitur terima media pindah dari Plus ke Core pada rilis 2024.10, dan ada sumber yang menyebut perubahan lebih lanjut — **verifikasi tier dan batasannya di halaman resmi WAHA saat berlangganan**, jangan pakai tabel ini sebagai kebenaran final.

### 3.2 Pemilihan engine

WAHA menyediakan beberapa engine dengan karakteristik yang sangat berbeda.

| Engine | Basis | Browser | Cocok untuk |
|--------|-------|---------|-------------|
| `WEBJS` | Puppeteer menjalankan WhatsApp Web sungguhan | Ya, Chromium | Fitur paling lengkap, tapi berat |
| `WPP` | Otomasi browser | Ya, Chromium | Fitur paling lengkap |
| `NOWEB` | Pustaka Node.js/TypeScript berbasis Baileys, WebSocket langsung | Tidak | Banyak sesi, stabil, banyak dipakai |
| `GOWS` | Pustaka Golang (whatsmeow), WebSocket langsung | Tidak | Banyak sesi, generasi terbaru — disebut WAHA sebagai calon pengganti NOWEB |

**Pilihan untuk satsy: `NOWEB`, dengan `GOWS` dievaluasi di beta.**

Alasannya: engine berbasis browser menjalankan satu instance Chromium per sesi. Untuk pool nomor, itu berarti puluhan Chromium di satu host — konsumsi memori yang membuat rasio sesi per server jatuh drastis. Engine tanpa browser memungkinkan lebih banyak sesi per host, dan itu yang menentukan biaya infrastruktur.

`GOWS` lebih efisien lagi dan merupakan arah pengembangan WAHA, tapi lebih baru. Rencana: mulai dengan `NOWEB` yang sudah matang, ukur `GOWS` di beta dengan beban nyata, pindah kalau hasilnya lebih baik.

Catatan `NOWEB`: fitur store harus diaktifkan kalau butuh akses ke chat, kontak, dan riwayat pesan. satsy menyimpan riwayatnya sendiri di Postgres, jadi kebutuhan ini terbatas — tapi periksa saat implementasi.

**Angka konsumsi memori per sesi sengaja tidak dicantumkan di sini.** Ukur sendiri di beta dengan engine dan beban yang sebenarnya; angka yang beredar di internet bervariasi terlalu jauh untuk dijadikan dasar perencanaan kapasitas.

### 3.3 Batas sistem

WAHA menyatakan bisa berjalan dari 1 sesi sampai skala 500 sesi untuk kebutuhan SaaS. Pada rasio ~50 pengguna per nomor itu setara ~25.000 pengguna — jauh melampaui kebutuhan fase 1, jadi WAHA bukan pengekang skala. Yang mengekang adalah jumlah HP dan SIM yang harus dikelola.

## 4. Pool nomor

Setiap pengguna WhatsApp ditugaskan ke satu nomor dari pool.

### Yang sebenarnya membatasi: pesan, bukan kepala

Menugaskan pengguna ke nomor berdasarkan jumlah kepala adalah cara yang salah, karena pengguna berat menghasilkan empat kali lebih banyak pesan daripada pengguna ringan. Penugasan dilakukan berdasarkan **anggaran pesan harian**, dan jumlah pengguna hanyalah hasilnya.

| Parameter | Nilai | Alasan |
|-----------|-------|--------|
| **Pesan keluar per nomor per hari** | **≤ 500** | Batas mengikat. Konservatif untuk nomor yang sudah matang. |
| **Pesan keluar per nomor per jam** | **≤ 40** | Praktisi melaporkan pembatasan langsung di atas ~60/jam. 40 memberi jarak. |
| Pengguna per nomor | **~50** (hasil, bukan target) | Lihat perhitungan di bawah |
| Nomor cadangan hangat | ≥ 2 setiap saat | Supaya failover tidak menunggu warm-up |
| Sesi per kontainer WAHA | 10–20 | Lihat catatan di bawah |

Perhitungan pesan keluar per pengguna per hari:

| Intensitas | Balasan reaktif | Pesan proaktif | Total keluar |
|------------|-----------------|----------------|--------------|
| Ringan | 3 | 2 | 5 |
| Sedang | 8 | 2 | 10 |
| Berat | 20 | 2 | 22 |

Dengan komposisi 60/30/10 yang dipakai di [05](../05-unit-economics.md), rata-ratanya **8,2 pesan keluar per pengguna per hari**. Pada anggaran 500/hari:

> 500 ÷ 8,2 ≈ **61 pengguna per nomor**

Angka yang dipakai spec ini adalah **50**, bukan 61 — memberi ruang untuk hari sibuk dan komposisi pengguna yang lebih berat dari asumsi.

**Angka 200 di versi sebelumnya salah** dan bertentangan dengan batas 500 pesan/hari di baris yang sama: 200 pengguna × 8,2 = 1.640 pesan/hari, lebih dari tiga kali anggarannya.

Rasio ini bisa dinaikkan bertahap ke 80–100 setelah ada data pemblokiran nyata, atau kalau pesan proaktif dipindahkan ke Telegram — lihat bagian berikutnya.

### Sinyal yang sebenarnya memicu pemblokiran

Volume mentah bukan pemicu utama. Yang dipantau Meta adalah pola, dan tiga rasio berikut lebih menentukan daripada jumlah pesan:

| Sinyal | Zona aman | Zona bahaya |
|--------|-----------|-------------|
| **Block rate** (pengguna memblokir ÷ pesan terkirim) | < 1% | > 2% memicu penurunan kualitas dan pembatasan |
| **Reply rate** (pesan yang dibalas ÷ pesan terkirim) | > 30% | < 15% dibaca sebagai bukti penerima tidak menginginkan pesannya |
| **Kecepatan** | < 40 pesan/jam | > 60 pesan/jam dilaporkan memicu pembatasan langsung |

**Di sini satsy punya keunggulan struktural yang nyata.** Alat blast punya reply rate 5–10% karena pesannya searah. satsy adalah percakapan dua arah: setiap balasan reaktif dipicu pesan masuk, jadi rasionya mendekati 1:1. Untuk pengguna sedang — 8 balasan reaktif ditambah 2 pesan proaktif yang ~25% dibalas — rasionya sekitar **85%**, jauh di atas ambang aman.

Yang merusak rasio itu cuma satu hal: **pengguna yang berhenti aktif tapi tetap dikirimi pesan proaktif.** Itu murni keluar tanpa balasan, dan kalau menumpuk akan menarik rasio seluruh nomor ke bawah. Aturan di [F08](F08-asisten-proaktif.md#6-batasan-keras) — berhenti total setelah 14 hari tidak aktif — bukan sekadar sopan santun produk; itu yang menjaga nomor tetap hidup.

### Ledakan pagi: pola paling berbahaya di desain satsy

Morning brief dikirim ke semua pengguna pada jam yang mereka pilih, dan mayoritas akan memilih default 07:00. Untuk satu nomor dengan 50 pengguna, itu berarti ~40 pesan berstruktur mirip terkirim dalam hitungan menit — persis bentuk yang dicari deteksi spam: banyak pesan dengan panjang dan struktur serupa, dalam satu jendela waktu, ke banyak penerima sekaligus.

Ini menabrak batas 40 pesan/jam sekaligus menciptakan tanda tangan broadcast.

Tiga aturan wajib:

1. **Sebar waktu kirim.** Jadwal brief tiap pengguna digeser acak ±25 menit dari jam yang dia pilih, dan pergeseran itu **tetap sama untuk pengguna yang sama** supaya briefnya tidak terasa datang di jam acak tiap hari. Ini mengubah ledakan 40 pesan dalam 5 menit menjadi aliran merata selama satu jam.
2. **Antrean per nomor dengan pembatas laju.** Adapter WhatsApp menahan pesan keluar supaya tidak pernah melebihi 40/jam per nomor, dengan jeda acak 1–4 detik antar pesan. Pesan yang tertahan diprioritaskan berdasarkan kepekaan waktunya — pengingat jatuh tempo lebih dulu, brief menyusul.
3. **Utamakan Telegram untuk pesan proaktif.** Kalau pengguna punya kedua kanal tertaut, kirim brief dan nudge lewat Telegram meskipun WhatsApp adalah kanal utamanya, dan simpan WhatsApp untuk percakapan reaktif. Ini memangkas ~25% pesan keluar WhatsApp, menaikkan reply rate nomor mendekati 100%, dan menaikkan kapasitas per nomor ke ~95 pengguna.

Aturan ketiga adalah tuas terbesar di seluruh dokumen ini: ia menghampir dua kali lipat kapasitas per nomor sekaligus menghilangkan pola paling mencurigakan. Konsekuensinya, pengguna yang hanya punya WhatsApp tanpa Telegram lebih mahal dilayani sekaligus lebih berisiko — dan itu argumen tambahan untuk mendorong penautan Telegram sejak onboarding.

**Kenapa tidak semua sesi dalam satu kontainer:** WAHA sanggup menjalankan banyak sesi dalam satu proses, tapi itu menjadikan kontainer tersebut titik kegagalan tunggal — satu restart mematikan seluruh WhatsApp sekaligus. Membaginya ke beberapa kontainer dengan 10–20 sesi masing-masing membuat gangguan bersifat parsial dan bisa dipulihkan bertahap.

### Status nomor

```
 warming ──→ active ──→ degraded ──→ banned ──→ retired
                ↑           │
                └───────────┘
```

| Status | Arti | Perlakuan |
|--------|------|-----------|
| `warming` | Nomor baru, sedang dibangun reputasinya | Tidak menerima pengguna. Lalu lintas rendah dan alami selama 14 hari. |
| `active` | Sehat, melayani pengguna | Normal |
| `degraded` | Ada sinyal masalah | Berhenti menerima pengguna baru, kurangi kecepatan kirim |
| `banned` | Diblokir Meta | Semua pengguna dipindahkan segera |
| `retired` | Tidak dipakai lagi | Disimpan untuk catatan |

## 5. Warm-up

Nomor baru yang langsung mengirim ratusan pesan ke nomor asing adalah pola yang paling cepat memicu pemblokiran. Warm-up 14 hari:

| Hari | Pesan keluar/hari | Aktivitas |
|------|-------------------|-----------|
| 1–3 | ≤ 10 | Percakapan manual dengan nomor internal |
| 4–7 | ≤ 40 | Ditambah beberapa pengguna internal |
| 8–14 | ≤ 150 | Naik bertahap |
| 15+ | ≤ 500 | Status `active`, mulai menerima pengguna |

Selama warm-up, profil nomor diisi lengkap lewat WAHA: foto, nama, deskripsi. Nomor tanpa profil terlihat seperti bot.

## 6. Perilaku yang mengurangi risiko pemblokiran

Ini yang paling menentukan — lebih menentukan daripada pilihan engine atau pustaka mana pun.

| Aturan | Diterapkan di |
|--------|---------------|
| **Pengguna selalu mengirim pesan pertama.** satsy tidak pernah memulai percakapan ke nomor yang belum pernah menghubunginya | [F01](F01-onboarding-dan-kanal.md#48-penautan-whatsapp) |
| **Tidak ada pesan massal.** Setiap pesan keluar adalah balasan atau pesan proaktif ke pengguna yang menyetujui | [F08](F08-asisten-proaktif.md) |
| **Berhenti mengirim ke pengguna yang tidak aktif** | [F08](F08-asisten-proaktif.md#6-batasan-keras) |
| **Jeda acak antar pesan keluar** (1–4 detik) | Adapter WA |
| **Kirim indikator mengetik sebelum balasan panjang** | Adapter WA — WAHA menyediakan endpoint presence |
| **Hormati jam tenang** | [F08](F08-asisten-proaktif.md#6-batasan-keras) |
| **Deteksi pemblokiran oleh pengguna dan berhenti segera** | Adapter WA |
| **Tanpa broadcast, tanpa grup, tanpa pesan pemasaran** | Kebijakan produk |

Batasan proaktif di [F08](F08-asisten-proaktif.md) bukan hanya soal pengalaman pengguna — ia juga yang menjaga nomor tetap hidup. Dua tujuan yang kebetulan sejalan.

## 7. Integrasi teknis

WAHA mengubah bentuk adapter WhatsApp dari pustaka in-process menjadi layanan HTTP. Ini justru mempertegas batas abstraksi kanal di [02](../02-arsitektur-teknis.md#31-channel-gateway).

```
Pesan masuk:
  WhatsApp → WAHA → webhook POST ke Channel Gateway
                  → normalisasi jadi InboundMessage → antre

Pesan keluar:
  Channel Gateway → POST /api/sendText ke WAHA → WhatsApp
```

Yang berpindah dari kode satsy ke WAHA:

| Tanggung jawab | Sebelumnya | Dengan WAHA |
|----------------|------------|-------------|
| Siklus hidup sesi, pemindaian QR | Kode sendiri | WAHA |
| Sambung ulang otomatis | Kode sendiri | WAHA |
| Multi-nomor | Kode sendiri | WAHA (satu sesi per nomor) |
| Penyimpanan state sesi | Kode sendiri | WAHA + PostgreSQL |
| Unduh media | Kode sendiri | WAHA |
| Normalisasi ke `InboundMessage` | Kode sendiri | Tetap kode sendiri |
| Kebijakan perilaku (jeda, batas, jam tenang) | Kode sendiri | **Tetap kode sendiri** |

Baris terakhir penting. WAHA tidak tahu apa-apa tentang aturan di bagian 6, dan tidak akan menghentikanmu melanggarnya.

### Keamanan endpoint webhook

Endpoint webhook menerima seluruh isi pesan pengguna. Ia harus:

- Hanya menerima koneksi dari jaringan internal, bukan dari internet publik
- Memverifikasi header rahasia yang disetel di konfigurasi WAHA
- Idempoten terhadap pengiriman ganda — WAHA mengulang webhook yang gagal
- Membalas cepat lalu memproses secara asinkron; jangan proses AI di dalam handler webhook

### Penyimpanan state sesi

State sesi disimpan di PostgreSQL lewat dukungan penyimpanan WAHA Plus, bukan di volume file.

Alasannya: state di disk mengikat sesi ke satu host. Kalau host mati, sesi hilang dan nomor harus dipindai QR ulang — yang selain merepotkan juga terlihat mencurigakan bagi Meta kalau sering terjadi. State di database membuat kontainer bisa pindah host tanpa kehilangan sesi.

Kolom `wa_numbers.session_state` di [03](../03-model-data.md#wa_numbers) tetap ada untuk metadata dan cadangan terenkripsi yang dikelola satsy sendiri; state operasional dipegang WAHA.

## 8. Deteksi dan failover

### Sinyal masalah

WAHA mengekspos status sesi lewat API. Pemantauan menariknya berkala dan menggabungkannya dengan sinyal dari pengiriman.

| Sinyal | Sumber | Tindakan |
|--------|--------|----------|
| Status sesi bukan `WORKING` > 2 menit | API status WAHA | Tandai `degraded` |
| Sesi kembali ke `SCAN_QR_CODE` tanpa diminta | Webhook status WAHA | Tandai `banned` — biasanya artinya sesi dicabut |
| Kegagalan kirim beruntun > 5 | Respons API WAHA | Tandai `degraded` |
| Kontainer WAHA tidak merespons | Health check | Restart kontainer; sesi dipulihkan dari Postgres |

### Alur failover

```
Nomor A ditandai banned
   ↓
Pilih nomor cadangan hangat B (status active, kapasitas cukup)
   ↓
Pindahkan channel_links pengguna A ke B
   ↓
Kirim pemberitahuan lewat TELEGRAM kalau tertaut,
   selain itu lewat EMAIL — tidak pernah lewat nomor pool lain:
   "Nomor WhatsApp satsy berubah. Simpan nomor baru: +62 8xx.
    Balas 'halo' ke nomor itu supaya nyambung lagi."
   ↓
Pengguna mengirim pesan ke nomor B → tautan terverifikasi ulang
   ↓
Nomor A → retired, sesinya dihapus dari WAHA
```

**Poin krusial:** satsy tetap tidak mengirim pesan pertama ke nomor pengguna dari nomor B. Melanggar aturan itu saat pemulihan adalah cara paling cepat kehilangan nomor B juga — dan karena satu nomor melayani ~150 pengguna, pelanggarannya tidak pernah kecil: nomor B akan mengirim pesan pertama ke ~150 nomor asing sekaligus. Pemulihan seperti itu membakar nomor berikutnya dan bisa berantai ke seluruh pool.

**Pengguna WhatsApp-saja diberi tahu lewat email.** Sejak pendaftaran memakai Google OAuth ([F01](F01-onboarding-dan-kanal.md#41-pendaftaran-web)), setiap pengguna punya alamat email terverifikasi — jadi selalu ada jalur keluar yang tidak menyentuh nomor pool. Statusnya juga tampil di dashboard. Emailnya dibuka lebih lambat daripada chat, dan itu memang harga dari memilih satu kanal; yang tidak dikorbankan adalah nomor pool berikutnya.

### Target waktu pemulihan

| Tahap | Target |
|-------|--------|
| Deteksi | < 2 menit |
| Pemindahan pengguna | < 1 menit |
| Pemberitahuan terkirim | < 5 menit |
| Layanan pulih (pengguna dengan Telegram) | Langsung — tidak pernah terputus |
| Layanan pulih (pengguna WhatsApp-saja) | Bergantung pengguna membaca email lalu mengirim pesan ke nomor baru |
| Layanan WhatsApp pulih penuh | Bergantung pengguna mengirim pesan ke nomor baru |

Selama pengguna punya Telegram, **layanan tidak pernah benar-benar mati.** Ini inti dari strategi dua kanal.

Untuk pengguna WhatsApp-saja, layanan memang terputus sampai mereka mengirim pesan ke nomor baru. Pengingat yang jatuh tempo selama jeda itu diantrekan, bukan dibuang, dan dikirim begitu tautan pulih — dengan penanda bahwa waktunya sudah lewat. Ini konsekuensi yang diterima sadar dari membolehkan satu kanal saja.

## 9. Kriteria penerimaan

```gherkin
Skenario: Nomor baru menjalani warm-up penuh
  Diberikan sesi WAHA baru dibuat untuk sebuah nomor
  Ketika nomor itu berstatus warming
  Maka tidak ada pengguna yang ditugaskan padanya
  Dan batas kirim harian mengikuti jadwal warm-up
  Dan nomor tidak menjadi active sebelum 14 hari berlalu

Skenario: Penugasan berdasarkan anggaran pesan, bukan jumlah kepala
  Diberikan sebuah nomor sudah memikul proyeksi 480 pesan keluar per hari
  Ketika pengguna baru menautkan WhatsApp
  Maka dia ditugaskan ke nomor lain yang anggarannya masih longgar
  Dan kalau tidak ada yang tersedia, penautan ditunda dengan pemberitahuan

Skenario: Brief pagi disebar, tidak meledak serentak
  Diberikan 50 pengguna pada satu nomor memilih morning brief pukul 07:00
  Ketika brief dijadwalkan
  Maka waktu kirim tiap pengguna digeser acak dalam rentang ±25 menit
  Dan pergeseran itu tetap sama untuk pengguna yang sama tiap hari
  Dan tidak ada nomor yang melebihi 40 pesan keluar dalam satu jam

Skenario: Proaktif diutamakan lewat Telegram
  Diberikan pengguna punya Telegram dan WhatsApp tertaut
  Dan primary_channel bernilai whatsapp
  Ketika morning brief dikirim
  Maka brief dikirim lewat Telegram
  Dan percakapan reaktif tetap berjalan di WhatsApp

Skenario: Reply rate rendah menurunkan status nomor
  Diberikan reply rate sebuah nomor turun di bawah 15% selama 3 hari
  Ketika evaluasi kesehatan nomor berjalan
  Maka nomor ditandai degraded
  Dan berhenti menerima pengguna baru

Skenario: Pemblokiran memicu failover
  Diberikan nomor A melayani 150 pengguna dan sesinya kembali ke SCAN_QR_CODE
  Ketika failover berjalan
  Maka ke-150 pengguna dipindahkan ke nomor cadangan dalam waktu kurang dari 1 menit
  Dan pengguna yang punya Telegram menerima pemberitahuan di sana dalam 5 menit
  Dan pengguna WhatsApp-saja menerima pemberitahuan lewat email dalam 5 menit
  Dan tidak ada pesan yang dikirim dari nomor baru ke pengguna sebelum pengguna menghubungi lebih dulu

Skenario: Layanan berlanjut lewat Telegram selama gangguan
  Diberikan seluruh sesi WAHA sedang tidak sehat
  Ketika pengingat pengguna jatuh tempo
  Maka pengingat terkirim lewat Telegram
  Dan pengguna diberi tahu bahwa WhatsApp sedang bermasalah

Skenario: Pengingat pengguna WhatsApp-saja diantrekan selama gangguan
  Diberikan pengguna yang hanya menautkan WhatsApp dan nomornya sedang terblokir
  Ketika pengingatnya jatuh tempo
  Maka pengingat diantrekan, bukan dibuang
  Dan dikirim dengan penanda terlambat begitu pengguna menautkan ulang

Skenario: satsy tidak pernah memulai percakapan
  Diberikan nomor pengguna belum pernah mengirim pesan ke nomor pool manapun
  Ketika ada pesan proaktif yang jatuh waktunya untuk pengguna itu
  Maka pesan dikirim lewat Telegram, bukan WhatsApp

Skenario: Sesi bertahan saat kontainer WAHA di-restart
  Diberikan kontainer WAHA dimatikan dan dijalankan ulang di host lain
  Ketika kontainer baru dimulai
  Maka sesi dipulihkan dari penyimpanan PostgreSQL
  Dan tidak diperlukan pemindaian QR ulang

Skenario: Webhook ganda tidak menggandakan pemrosesan
  Diberikan WAHA mengirim webhook yang sama dua kali untuk satu pesan
  Ketika keduanya diterima
  Maka pesan hanya diproses sekali
  Dan channel_message_id yang menjadi kunci idempotensinya

Skenario: Webhook dari sumber tidak dikenal ditolak
  Ketika permintaan POST tiba di endpoint webhook tanpa header rahasia yang benar
  Maka permintaan ditolak
  Dan tidak ada pesan yang diproses

Skenario: Kegagalan kirim tidak menyembunyikan diri
  Diberikan WAHA mengembalikan kesalahan saat mengirim pesan
  Ketika kesalahan itu terjadi
  Maka pengiriman diulang dengan idempotencyKey yang sama
  Dan setelah 3 kegagalan, pengiriman beralih ke Telegram

Skenario: Pengguna memblokir bot terdeteksi
  Diberikan pengguna memblokir nomor WhatsApp satsy
  Ketika pengiriman berikutnya gagal dengan pola blokir
  Maka channel_link ditandai tidak aktif
  Dan seluruh pengiriman ke kanal itu dihentikan
  Dan pengguna tetap dilayani lewat Telegram
```

## 10. Jalur keluar ke API resmi

Lapisan abstraksi kanal ([02](../02-arsitektur-teknis.md#31-channel-gateway)) dirancang supaya perpindahan ini adalah penggantian satu adapter, bukan penulisan ulang. Dengan WAHA yang sudah berada di balik batas HTTP, batas itu justru lebih jelas.

| Aspek | WAHA (tidak resmi) | API resmi |
|-------|--------------------|-----------|
| Biaya per balasan | Rp0 | ~Rp396 (Rp356,65 + PPN 11%) setelah 1 Okt 2026 |
| Biaya proaktif 2×/hari | Rp0 | ~Rp23.760/pengguna/bulan |
| Biaya tetap | ~$19/bulan lisensi, untuk seluruh sistem | Biaya platform BSP |
| Tombol interaktif | Terbatas — diturunkan jadi daftar bernomor | Native |
| Risiko blokir | Tinggi | Rendah |
| Risiko kebijakan | — | Meta punya kebijakan tarif khusus "AI Provider" yang pernah diberlakukan di Brasil, Italia, dan Eropa (Feb–Mei 2026), dengan kategori pelacakan `AI_BOT`. Belum berlaku di Indonesia. |
| Harga langganan yang diperlukan | Rp29.000 | ~Rp223.000 untuk pengguna sedang, atau model berkuota |

**API resmi bukan berarti bebas risiko — risikonya hanya berpindah bentuk**, dari "nomor bisa diban" menjadi "tarif bisa berubah dan biaya naik mengikuti pemakaian".

Pemicu untuk mempertimbangkan perpindahan: lebih dari 2 pemblokiran nomor per bulan secara konsisten, atau perubahan penegakan dari Meta yang membuat pool tidak lagi bisa dipertahankan.

Bentuk yang bisa hidup kalau perpindahan itu terjadi: **Telegram tetap kanal utama Rp29.000 unlimited, WhatsApp resmi jadi add-on berkuota di atasnya** — bukan mengganti kanal sambil mempertahankan harga unlimited.

## 11. Data

`wa_numbers` dan `channel_links.wa_number_id`. Lihat [03](../03-model-data.md#wa_numbers).

Kolom tambahan untuk WAHA:

```sql
ALTER TABLE wa_numbers
  ADD COLUMN waha_session_name TEXT UNIQUE,   -- nama sesi di WAHA
  ADD COLUMN waha_instance     TEXT,          -- kontainer yang memegang sesi ini
  ADD COLUMN waha_engine       TEXT;          -- NOWEB | GOWS, untuk perbandingan di beta
```

`waha_engine` disimpan per nomor supaya `NOWEB` dan `GOWS` bisa dijalankan berdampingan di beta dan dibandingkan dengan data nyata, bukan dengan asumsi.

## 12. Metrik

| Metrik | Target |
|--------|--------|
| Block rate per nomor | < 1% |
| Reply rate per nomor | > 30% |
| Pesan keluar puncak per nomor per jam | ≤ 40 |
| Uptime sesi per nomor | ≥ 99% |
| Pemblokiran per bulan | ≤ 1 dari seluruh pool |
| Waktu pemulihan penuh setelah pemblokiran | ≤ 15 menit |
| Pengguna yang berhasil menautkan ulang setelah failover | ≥ 80% dalam 48 jam |
| Pengguna WhatsApp-saja yang menautkan ulang setelah failover | ≥ 60% dalam 7 hari |
| Email failover yang dibuka | Diukur di beta — menentukan apakah email cukup sebagai jalur darurat |
| Sesi per kontainer WAHA yang stabil | Diukur di beta — menentukan biaya infrastruktur |
| Perangkat pool yang diam > 24 jam | 0 — ini alarm aturan 14 hari |

Metrik kelima adalah yang paling perlu dijaga. Setiap pengguna tanpa kanal cadangan adalah pengguna yang akan benar-benar kehilangan layanan saat pemblokiran terjadi.

## 13. Fondasi fisik: perangkat & SIM

Bagian ini sering diabaikan sampai pool mati, padahal seluruh sistem berdiri di atasnya. WAHA tersambung ke WhatsApp sebagai **linked device** — sama persis dengan WhatsApp Web. Artinya setiap nomor di pool tetap membutuhkan satu registrasi WhatsApp di perangkat sungguhan.

### Aturan WhatsApp yang mengikat

| Aturan | Konsekuensi untuk satsy |
|--------|-------------------------|
| HP **tidak perlu online terus-menerus** — linked device bekerja mandiri | WAHA tetap mengirim dan menerima meski HP mati sementara |
| **HP harus terhubung minimal sekali tiap 14 hari** | Kalau lewat, **seluruh linked device di nomor itu logout otomatis**. Ini pembunuh utamanya. |
| **Logout di HP = semua linked device ikut mati** | HP tidak boleh di-logout, di-factory reset, atau WhatsApp-nya di-uninstall |
| **Maksimum 4 linked device per nomor** | Cukup untuk 1 sesi WAHA aktif + cadangan; jangan dihabiskan |
| **2 akun per HP secara native** (butuh dual SIM atau eSIM) | Satu HP bisa memegang 2 nomor pool |
| WhatsApp Business adalah aplikasi terpisah | Bisa menambah nomor lagi di HP yang sama, tapi lihat catatan risiko di bawah |

### Berapa perangkat yang dibutuhkan

Pada rasio ~50 pengguna per nomor:

| Pengguna WhatsApp | Nomor aktif | + cadangan hangat | Total nomor | HP (2 nomor/HP) |
|-------------------|-------------|-------------------|-------------|-----------------|
| 200 | 4 | 2 | 6 | 3 |
| 500 | 10 | 2 | 12 | 6 |
| 1.000 | 20 | 2 | 22 | 11 |
| 2.000 | 40 | 3 | 43 | 22 |

Kalau aturan "proaktif lewat Telegram" diterapkan dan mayoritas pengguna menautkan kedua kanal, rasionya naik ke ~95 dan seluruh kolom di tabel ini turun hampir setengah.

**Batas 2 nomor per HP dipilih sengaja, meskipun secara teknis bisa lebih.** Menumpuk 4 nomor di satu HP mengubah HP itu jadi titik kegagalan yang menjatuhkan 800 pengguna sekaligus, dan pola beberapa akun bisnis di satu perangkat lebih menarik perhatian daripada dua.

### Perkiraan biaya

| Komponen | Biaya |
|----------|-------|
| HP Android bekas (cukup yang murah) | ~Rp700.000/unit, sekali beli |
| Kartu SIM prabayar | ~Rp50.000 aktivasi + ~Rp20.000/bulan masa aktif |
| USB hub berdaya, WiFi | Diabaikan |

Untuk 1.000 pengguna WhatsApp (22 nomor, 11 HP): ~Rp7,7 juta sekali beli, diamortisasi 24 bulan = Rp321.000/bulan, ditambah ~Rp440.000/bulan masa aktif SIM. Totalnya **~Rp761/pengguna/bulan**.

Biaya ini hampir linear terhadap jumlah pengguna — tidak banyak membaik dengan skala, karena tiap ~50 pengguna menuntut satu nomor lagi. [05](../05-unit-economics.md#5-biaya-lain-per-pengguna-pro-per-bulan) memakai **Rp750/pengguna/bulan**.

Menerapkan aturan "proaktif lewat Telegram" memangkas angka ini menjadi sekitar **Rp400/pengguna/bulan**.

### Lima cara pool ini mati, dan pencegahannya

**1. Aturan 14 hari.** HP mati karena baterai habis, WiFi putus, atau HP terselip di laci — dan tidak ada yang sadar. Empat belas hari kemudian seluruh sesi WAHA di nomor itu logout serentak.

Yang membuat ini berbahaya: **pemantauan WAHA tidak akan memperingatkanmu.** Sesi tetap sehat selama 14 hari penuh. Kamu baru tahu setelah semuanya mati.

*Pencegahan:* HP menyala 24/7, tercolok daya, di satu lokasi tetap dengan WiFi stabil. Ditambah pemantauan independen di sisi perangkat — heartbeat dari tiap HP ke sistem satsy, dengan alarm kalau ada yang diam lebih dari 24 jam. Alarm ini harus terpisah dari alarm status sesi WAHA, karena keduanya mengukur hal yang berbeda.

**2. Masa aktif SIM habis.** Kartu prabayar Indonesia punya masa aktif. Kalau habis, nomor bisa hangus dan didaur ulang operator — artinya kamu kehilangan nomornya, dan orang lain mendapatkannya.

*Pencegahan:* isi ulang otomatis atau terjadwal, dengan pengingat yang tercatat di sistem, bukan di kepala.

**3. Permintaan verifikasi ulang.** WhatsApp sesekali meminta verifikasi ulang lewat SMS atau telepon. Kalau SIM tidak berada di perangkat yang bisa menerimanya, nomor itu selesai.

*Pencegahan:* SIM harus tetap terpasang di HP yang menyala, bukan disimpan terpisah.

**4. Kesalahan manusia.** Factory reset, uninstall, logout tidak sengaja, update yang menghapus data aplikasi.

*Pencegahan:* HP pool bukan HP yang dipakai untuk hal lain. Tanpa akun Google pribadi, tanpa aplikasi lain, kunci layar aktif, dan tidak dipinjamkan.

**5. Perangkat hilang atau rusak.** HP pool adalah aset bisnis, dan isinya tidak bisa dibeli ulang.

*Pencegahan:* lokasi terkunci, dan minimal satu nomor cadangan hangat siap pakai setiap saat.

### Kenapa bukan emulator Android

Menjalankan WhatsApp di emulator pada server terdengar lebih rapi daripada rak berisi HP: tidak ada baterai, tidak ada WiFi, semuanya di satu tempat. Tapi registrasi awal tetap butuh SIM yang bisa menerima SMS, WhatsApp punya deteksi lingkungan emulator, dan kegagalannya sulit didiagnosis. Pada skala 10 nomor, lima HP bekas di satu rak adalah jawaban yang membosankan dan justru karena itu lebih baik.

Pertimbangkan ulang kalau pool tumbuh melewati ~30 nomor, di mana pengelolaan perangkat fisik mulai jadi pekerjaan tersendiri.

### Penautan sesi

Sesi WAHA ditautkan ke nomor lewat pemindaian QR dari HP, sama seperti WhatsApp Web. Sebagian engine juga mendukung penautan lewat kode 8 digit yang lebih praktis kalau HP tidak berada di dekat layar — **periksa dukungannya di dokumentasi WAHA untuk engine yang dipakai** sebelum menyusun prosedur.

Batas 4 linked device per nomor memberi ruang untuk satu sesi WAHA cadangan di kontainer berbeda. Ini menarik untuk ketahanan, tapi menambah kerumitan sinkronisasi — jangan dipakai di fase 1.

## 14. Yang harus disiapkan di luar kode

- Langganan WAHA Plus, dan verifikasi ulang batasan tier saat berlangganan
- HP dan kartu SIM sesuai tabel di bagian 13, dengan proses pengadaan yang bisa diulang
- Lokasi fisik tetap untuk rak HP, dengan daya dan WiFi yang andal
- Sistem heartbeat per perangkat, terpisah dari pemantauan sesi WAHA
- Isi ulang SIM terjadwal
- Anggaran untuk nomor cadangan yang menganggur selama warm-up
- Prosedur tertulis untuk menambahkan nomor baru ke pool
- Keputusan bisnis tentang apa yang dilakukan kalau pemblokiran menjadi rutin

## 15. Sumber

- [WAHA — situs resmi](https://waha.devlike.pro/)
- [WAHA — perbandingan engine](https://waha.devlike.pro/docs/how-to/engines/)
- [WAHA Core vs Plus vs PRO — DeepWiki](https://deepwiki.com/devlikeapro/waha-docs/7.1-waha-core-vs-plus-vs-pro)
- [Meta — kebijakan tarif untuk AI Providers](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing/ai-providers/)
- [Meta — Pricing on the WhatsApp Business Platform](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing)
- [WhatsApp multi-device dan batas 14 hari — Polser](https://blog.polser.io/whatsapp-multi-device-support-2024-guide/)
- [Multi-akun dalam satu HP — Blueticks](https://blueticks.co/blog/whatsapp-business-multiple-numbers)
