# Privasi, Keamanan & Kepatuhan UU PDP

Versi 0.1 · 2026-09-04

> **Dokumen ini bukan nasihat hukum.** Isinya adalah rancangan teknis dan operasional yang disusun agar kepatuhan bisa dicapai. Sebelum peluncuran publik, seluruh bagian yang menyangkut UU PDP harus ditinjau penasihat hukum yang kompeten di bidang pelindungan data Indonesia.

## 1. Kenapa ini bab tersendiri, bukan catatan kaki

satsy menyimpan hal-hal yang justru orang sembunyikan: jadwal medis, nominal utang, nomor rekening, isi kontrak, foto KTP, percakapan pribadi. Kategori produk ini mengumpulkan data yang lebih sensitif daripada kebanyakan aplikasi konsumen, dari pengguna yang menyerahkannya tanpa berpikir panjang karena antarmukanya terasa seperti chat biasa.

Memoris menjadikan keamanan sebagai materi pemasaran di halaman depan. Untuk bertarung langsung, satsy setidaknya harus setara — dan lebih baik kalau bisa lebih spesifik daripada mereka.

## 2. Data yang dikumpulkan

| Kategori | Contoh | Sensitivitas |
|----------|--------|--------------|
| Identitas kanal | Nomor telepon (WA), user ID Telegram, nama tampilan | Sedang |
| Isi percakapan | Semua pesan masuk dan keluar | Tinggi |
| Item | Pengingat, tugas, catatan, acara, kontak | Tinggi |
| Lampiran | Foto, PDF, dokumen, voice note | Tinggi — bisa memuat data pribadi spesifik |
| Memori turunan | Fakta dan preferensi yang disimpulkan AI | Tinggi |
| Data pembayaran | Riwayat transaksi | Sedang — detail kartu tidak pernah menyentuh sistem satsy |
| Telemetri | Waktu pakai, jumlah token, biaya | Rendah |

**Yang tidak dikumpulkan, dan harus tetap begitu:** lokasi presisi, daftar kontak perangkat, riwayat browsing, akses mikrofon di luar voice note yang dikirim sengaja, dan data biometrik.

## 3. Dasar pemrosesan

Di bawah UU No. 27 Tahun 2022, pemrosesan data pribadi memerlukan dasar yang sah. Pemetaan untuk satsy:

| Pemrosesan | Dasar |
|------------|-------|
| Menyimpan dan menampilkan item yang dibuat pengguna | Pelaksanaan perjanjian |
| Mengirim pengingat yang diminta pengguna | Pelaksanaan perjanjian |
| Menyimpan nama orang ketiga yang disebut pengguna (`target_label`) | Kepentingan sah — hanya nama apa adanya, disimpan atas perintah pengguna, tidak pernah dipakai menghubungi orang itu |
| Menyimpan kontak orang ketiga beserta nomornya | Pelaksanaan perjanjian atas perintah pengguna. **satsy tidak pernah menghubungi orang ketiga**; nomor hanya dipakai membentuk tautan yang dikirim pengguna sendiri ([F03](features/F03-pengingat.md#45-pengingat-yang-melibatkan-orang-lain)) |
| Memproses pesan anggota grup yang bukan pengguna | **Tindakan aktif orang itu sendiri.** satsy hanya memproses pesan yang memanggilnya (`@satsy`); obrolan lain tidak dibaca, tidak dikirim ke model, tidak disimpan. Pemberitahuan dikirim saat satsy bergabung ([F13](features/F13-grup-dan-paket-bareng.md#41-aturan-yang-menentukan-segalanya-satsy-hanya-mendengar-saat-dipanggil)) |
| Menyimpan nama tampilan anggota grup non-pengguna | Kepentingan sah — hanya untuk menampilkan pembuat item. Tidak dibuatkan akun. |
| Mengirim isi pesan ke penyedia LLM untuk diproses | Pelaksanaan perjanjian + pemberitahuan jelas tentang subprosesor |
| Telemetri agregat untuk perbaikan produk | Kepentingan yang sah |
| Membaca isi data pengguna untuk dukungan teknis | Persetujuan spesifik per kejadian |

satsy tidak mengirim pesan yang tidak diminta, jadi tidak ada pemrosesan yang bersandar pada persetujuan di tabel ini. Setiap pesan keluar adalah balasan, atau pengingat yang pengguna sendiri yang menjadwalkannya. Kalau suatu saat satsy mulai menyapa duluan, barisnya harus kembali ke tabel ini lengkap dengan persetujuan yang eksplisit, terpisah, dan bisa ditarik — bukan dianggap tersirat dari fakta pengguna mendaftar.

## 4. Hak subjek data

UU PDP memberi hak yang harus bisa dilaksanakan, bukan sekadar disebut di kebijakan privasi. Setiap hak harus punya jalur nyata di produk:

| Hak | Cara pemenuhan di satsy | Target waktu |
|-----|-------------------------|--------------|
| Mendapat informasi | Kebijakan privasi + ringkasan bahasa manusia saat onboarding | Segera |
| Akses & salinan | Perintah `/dataku` di chat, atau tombol di dashboard → berkas JSON + ZIP lampiran | ≤ 3 hari kerja, otomatis |
| Perbaikan | Diedit lewat chat atau dashboard | Segera |
| Penghapusan | Perintah `/hapusakun` dengan konfirmasi dua langkah | ≤ 7 hari, termasuk objek S3 |
| Keberatan atas keputusan otomatis | satsy tidak membuat keputusan berdampak hukum; klasifikasi capture selalu bisa dikoreksi | Segera |
| Portabilitas | Ekspor berformat mesin, sama dengan hak akses | ≤ 3 hari kerja |

Ekspor dan penghapusan harus **otomatis sejak hari pertama**. Proses manual lewat email akan gagal begitu volumenya naik, dan kegagalannya adalah pelanggaran hukum, bukan sekadar keluhan pelanggan.

Setiap pelaksanaan hak dicatat di `audit_log`.

## 5. Enkripsi & penyimpanan

| Lapisan | Perlakuan |
|---------|-----------|
| Transit | TLS 1.3 di semua koneksi |
| Database saat diam | Enkripsi tingkat volume dari penyedia |
| Lampiran di S3 | Enkripsi sisi server (SSE-S3, disetel per objek); kunci objek tidak bisa ditebak dan berada di bawah prefiks per pengguna |
| Kredensial sesi WhatsApp | Terenkripsi di aplikasi sebelum disimpan (`wa_numbers.session_state`), kunci dari secret manager |
| Tautan yang dibuka satsy | Alamat hasil resolusi DNS diperiksa sebelum tiap permintaan dan tiap redirect; rentang privat, loopback, dan metadata cloud (169.254.169.254) ditolak. Tanpa ini, tautan dari ruang obrolan bisa dipakai membaca jaringan internal satsy sendiri |
| Kolom bertanda sensitif | AES-256-GCM tingkat kolom untuk isi brankas (`memories.content_encrypted`), `user_id` sebagai AAD, kunci dari `VAULT_ENCRYPTION_KEY` di secret manager. Salinan terangnya tidak ada: check constraint database menolak baris brankas yang masih menyimpan isi di kolom biasa, dan embedding-nya dibuang supaya pencarian rutin tidak bisa menemukannya — lihat [F07](features/F07-brankas-dokumen.md) |
| Rahasia aplikasi | Secret manager, tidak pernah di repo atau berkas `.env` di produksi |

**Yang secara sadar tidak diterapkan:** enkripsi ujung ke ujung untuk seluruh data. E2EE tidak mungkin digabungkan dengan asisten AI yang harus membaca isi data untuk bekerja. Mengklaim E2EE sementara isinya dikirim ke penyedia LLM adalah klaim yang menyesatkan. Yang bisa dan harus dinyatakan dengan jujur: enkripsi in transit dan at rest, kontrol akses ketat, dan tidak ada pelatihan model dengan data pengguna.

## 6. Subprosesor

Harus diumumkan di kebijakan privasi, dengan lokasi pemrosesan.

| Subprosesor | Fungsi | Data yang diproses |
|-------------|--------|--------------------|
| OpenAI (Responses API) | Pemrosesan bahasa | Isi pesan, potongan dokumen, memori terambil |
| Penyedia STT | Transkripsi voice note | Audio |
| AWS S3 | Penyimpanan objek | Lampiran |
| Penyedia VPS & database | Hosting | Seluruh data aplikasi |
| Payment gateway | Pembayaran | Identitas dan transaksi, tanpa detail kartu |
| Telegram, WhatsApp | Transportasi pesan | Isi pesan |
| Google (Sign-In) | Autentikasi | Identitas akun, alamat email |
| Penyedia email transaksional | Pemberitahuan darurat kanal | Alamat email, nomor WhatsApp pengganti |

**Transfer lintas batas.** Sebagian besar penyedia di atas memproses data di luar Indonesia. UU PDP mengatur transfer ke luar wilayah, dan pemenuhannya menuntut salah satu dari beberapa mekanisme yang tersedia. **Ini titik kepatuhan yang paling menuntut tinjauan hukum**, dan tidak boleh diselesaikan dengan asumsi teknis.

## 7. Retensi

| Data | Retensi |
|------|---------|
| Item aktif | Selama akun hidup |
| Item terhapus (soft delete) | 30 hari, lalu dihapus permanen |
| Pesan | 12 bulan, kecuali jadi asal-usul item atau memori yang masih hidup |
| Memori paket gratis | 30 hari |
| Memori paket Pro | Selama akun hidup |
| Lampiran | Mengikuti item induknya |
| `audit_log` | 24 bulan |
| Data setelah akun dihapus | Dihapus dalam 7 hari, kecuali yang wajib disimpan untuk kewajiban pajak atau hukum |

## 8. Kontrol akses internal

- Akses produksi hanya lewat autentikasi multi-faktor.
- **Tidak ada akses baca ke isi data pengguna secara default**, termasuk untuk pengembang. Yang tersedia adalah metadata dan log terstruktur tanpa isi pesan.
- Akses ke isi data untuk dukungan teknis memerlukan persetujuan eksplisit pengguna per kejadian, dicatat di `audit_log`, dan otomatis kedaluwarsa dalam 24 jam.
- Log tidak boleh memuat isi pesan. Ini mudah dilanggar tanpa sengaja saat debugging — perlu aturan linting dan tinjauan kode.

## 9. Penanganan insiden

UU PDP mewajibkan pemberitahuan kebocoran data pribadi kepada subjek data dan otoritas dalam **3 × 24 jam** sejak diketahui. *(Detail prosedural perlu dikonfirmasi penasihat hukum.)*

Rencana yang harus siap sebelum peluncuran:

1. **Deteksi** — alarm pada pola akses tidak wajar, kegagalan autentikasi beruntun, dan ekspor data dalam jumlah besar.
2. **Penahanan** — kemampuan mencabut sesi dan merotasi rahasia dalam hitungan menit, bukan jam.
3. **Penilaian** — audit log harus cukup untuk menjawab: data siapa, berapa banyak, dan apa isinya.
4. **Pemberitahuan** — template siap pakai untuk subjek data dan otoritas, dalam bahasa Indonesia.
5. **Perbaikan** — postmortem tertulis, tanpa mencari kambing hitam.

Kemampuan menjawab "data siapa saja yang terdampak" adalah yang paling sering tidak dimiliki startup saat insiden terjadi. Itu sebabnya `audit_log` masuk skema inti, bukan ditambahkan belakangan.

## 10. Yang ditampilkan ke pengguna

Kepercayaan dibangun dengan spesifik, bukan dengan lencana. Halaman keamanan sebaiknya menyatakan hal yang bisa diverifikasi:

- Di mana data disimpan, dan siapa saja subprosesornya
- Bahwa data pengguna tidak dipakai melatih model AI
- Bahwa tim tidak bisa membaca isi data tanpa izin eksplisit per kejadian
- Cara mengekspor dan menghapus, dengan perintah yang bisa langsung dicoba
- Apa yang **tidak** dienkripsi ujung ke ujung, dan mengapa
- Untuk brankas ([F07](features/F07-brankas-dokumen.md)): bahwa isinya dienkripsi terpisah dan tidak ikut terambil pencarian rutin, tapi kuncinya ada di satsy dan isinya tetap diproses ketika penggunanya sendiri menanyakannya. Kalimat itu sudah tampil di halaman Brankas, bukan hanya di halaman keamanan

Poin terakhir terasa berlawanan dengan naluri pemasaran, tapi justru itu yang membedakan pernyataan keamanan yang jujur dari yang generik — dan pengguna yang paling peduli privasi adalah yang paling bisa membedakan keduanya.

## 11. Daftar periksa sebelum peluncuran publik

- [ ] Kebijakan privasi ditinjau penasihat hukum
- [ ] Ketentuan layanan ditinjau penasihat hukum
- [ ] Mekanisme transfer data lintas batas ditentukan dan didokumentasikan
- [ ] Kebutuhan Pejabat Pelindung Data Pribadi dinilai
- [ ] Ekspor data otomatis berfungsi ujung ke ujung
- [ ] Penghapusan akun otomatis berfungsi, termasuk objek S3
- [ ] `audit_log` terisi untuk semua peristiwa yang diwajibkan
- [ ] Log diverifikasi tidak memuat isi pesan
- [ ] Rencana penanganan insiden tertulis dan diujicobakan sekali
- [ ] Daftar subprosesor dipublikasikan
- [ ] Kontrol akses produksi diaudit
