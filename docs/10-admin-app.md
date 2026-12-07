# Admin App

Versi 0.1 · 2026-09-15 · **status: rancangan, belum ada kode**

Dokumen ini merencanakan aplikasi internal untuk memantau dan mengoperasikan satsy: pengguna, pendapatan, biaya AI, pengingat, antrian, kanal, dan kesehatan server. Di dalamnya ada keputusan arsitektur, cara login, peta fitur per layar, data yang belum tersedia, dan urutan pengerjaan.

## 1. Tujuan dan batasan

**Tujuan.** Satu tempat untuk menjawab lima pertanyaan harian tanpa SSH ke VPS atau menulis SQL:

1. Apakah sistemnya sehat sekarang? (proses hidup, antrian tidak macet, WhatsApp tersambung, pengingat tepat waktu)
2. Siapa yang memakai, dan seberapa aktif? (pendaftar baru, aktif harian, retensi)
3. Berapa uang yang masuk? (pembayaran, langganan aktif, MRR, trial yang jadi berbayar)
4. Berapa biaya AI-nya, dan siapa yang paling mahal? (token, biaya per pengguna, margin)
5. Ada pengguna yang butuh ditolong? (pembayaran nyangkut, kanal putus, file gagal dibaca)

**Batasan yang membentuk semua keputusan di bawah.** Tiga batasan ini tidak bisa ditawar:

- **Hanya metadata, bukan isi data pengguna.** [06 §8](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/06-privasi-keamanan-pdp.md#8-kontrol-akses-internal) menyatakan tidak ada akses baca ke isi data pengguna secara default, termasuk untuk pengembang. Jadi admin app menampilkan *jumlah, status, waktu, biaya, dan error*, tetapi tidak menampilkan isi pesan, judul pengingat, isi catatan, nama file, maupun teks hasil ekstraksi. "Monitoring semuanya" di dokumen ini berarti semua *keadaan sistem*, bukan semua *isi*. Akses ke isi hanya lewat izin pengguna per kejadian ([§4.16](#416-akses-dukungan-dengan-izin-fase-3)).
- **Semua tulis lewat aturan bisnis yang sudah ada.** Alasannya sama dengan [02 §3.5](02-arsitektur-teknis.md#35-rest-api): kalau admin punya jalur `UPDATE` sendiri ke database, aturan kuota, penjadwalan ulang pengingat, dan audit trail harus ditulis dua kali. Aksi admin memanggil service yang sudah ada (`BillingService`, `ItemsService`, dan lainnya), bukan query mentah.
- **Satu VPS 8 GB.** Tidak ada ruang untuk Metabase (JVM, 1 GB lebih) atau stack Loki + Prometheus + Grafana lengkap. Admin app harus ringan, dan agregasi berat dihitung sekali sehari, bukan setiap kali halaman dibuka.

## 2. Keputusan arsitektur

| Keputusan | Pilihan | Alasan |
|-----------|---------|--------|
| Letak frontend | Aplikasi Next.js terpisah, `projects/admin`, di `admin.satsy.id` | Rute admin tidak ikut di bundle publik `satsy.id`, domainnya bisa dibatasi di level jaringan tanpa menyentuh landing page, dan cookie admin tidak berbagi domain dengan cookie pengguna |
| Letak backend | Modul baru `admin` di `projects/api`, prefix `/admin/*` | Memakai entity, service, dan koneksi DB yang sudah ada. Tidak ada koneksi database dari Next.js, konsisten dengan [02 §3.6](02-arsitektur-teknis.md#36-dashboard-web) |
| Jalur panggilan | Browser → `admin.satsy.id` (server Next.js) → `http://api:3100/admin/*` lewat jaringan Docker | API key servis tidak pernah sampai ke browser. `/admin/*` diblokir di `api.satsy.id` publik |
| Login | API key dari env, ditukar jadi cookie sesi bertanda tangan | Sesuai permintaan. Detail dan risikonya di [§3](#3-autentikasi-api-key-dari-env) |
| Agregasi | Kueri langsung + cache Redis 30–60 detik untuk angka *sekarang*. Tabel rollup harian untuk tren dan kohort | Menghitung retensi D30 dari `messages` setiap buka halaman akan membebani Postgres yang sama dengan agent |
| Tool siap pakai | Tidak dipakai sebagai inti | AdminJS dan sejenisnya membuka CRUD tabel mentah (melanggar batasan metadata dan melewati aturan bisnis). bull-board menampilkan payload job yang bisa berisi data pengguna. Metabase terlalu berat untuk VPS ini |

### Alur panggilan

```
 Kamu (browser)
     │  HTTPS, cookie satsy_admin
     ▼
 Caddy ── admin.satsy.id ── (IP allowlist / Tailscale, lihat §3.5)
     │
     ▼
 admin:3000  (Next.js, projects/admin)
     │  proxy.ts: cek cookie → tolak kalau tidak sah
     │  server component / route handler
     │  header  X-Admin-Key: $ADMIN_API_KEY
     ▼
 api:3100/admin/*   (jaringan docker "satsy", tidak lewat internet)
     │  AdminApiKeyGuard
     ├── PostgreSQL  (metadata + rollup)
     ├── Redis       (BullMQ, heartbeat, cache)
     ├── Telegram Bot API / WAHA  (status kanal)
     └── Tripay      (cek ulang status pembayaran)
```

## 3. Autentikasi: API key dari env

### 3.1 Variabel lingkungan

| Variabel | Dipasang di | Isi |
|----------|-------------|-----|
| `ADMIN_LOGIN_KEY` | `admin` | Kunci yang kamu ketik di halaman login. Minimal 32 karakter acak (`openssl rand -base64 32`) |
| `ADMIN_SESSION_SECRET` | `admin` | Untuk menandatangani cookie sesi. Minimal 32 byte, **berbeda** dari login key |
| `ADMIN_SESSION_TTL_HOURS` | `admin` | Umur sesi, default `12` |
| `ADMIN_API_URL` | `admin` | `http://api:3100` di produksi |
| `ADMIN_API_KEY` | `admin` dan `api` | Kunci servis antara server Next.js dan API. Tidak pernah diketik manusia |
| `ADMIN_API_KEY_PREVIOUS` | `api` (opsional) | Kunci lama yang masih diterima selama rotasi |

Kenapa login key dan API key dipisah: login key diketik manusia, jadi lebih mungkin bocor lewat password manager, riwayat clipboard, atau layar yang terlihat orang lain. Kalau keduanya sama, kebocoran login key langsung memberi akses ke seluruh API admin dari mana saja yang bisa menjangkau `api:3100`. Dengan dua kunci, login key yang bocor masih harus melewati halaman login beserta rate limit dan pembatasan jaringannya.

Kedua sisi **gagal tertutup**: kalau `ADMIN_API_KEY` kosong atau lebih pendek dari 32 karakter, `AdminApiKeyGuard` menolak semua permintaan, dan validasi env di `env.validation.ts` menolak start di produksi.

### 3.2 Alur login

1. `GET /login` menampilkan satu input kunci dan tombol "Masuk".
2. Server action menerima kunci, lalu:
   - Mengecek rate limit: **5 percobaan gagal per IP per 15 menit**, setelah itu terkunci 15 menit. Satu instance admin, jadi penyimpanan di memori sudah cukup. Pindah ke Redis kalau suatu saat ada dua instance.
   - Membandingkan `sha256(input)` dengan `sha256(ADMIN_LOGIN_KEY)` memakai `crypto.timingSafeEqual`. Keduanya di-hash dulu supaya panjangnya selalu sama dan waktu perbandingan tidak membocorkan panjang kunci.
3. Kalau cocok, server membuat cookie `satsy_admin` berisi `{ iat, exp, kid }` yang ditandatangani HMAC-SHA256 dengan `ADMIN_SESSION_SECRET`:
   - `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/`, tanpa atribut `Domain` (host-only `admin.satsy.id`)
   - `kid` = 8 karakter pertama `sha256(ADMIN_LOGIN_KEY)`. Nilai ini jadi identitas actor di audit (`admin:<kid>`), jadi setelah kunci dirotasi, log bisa membedakan sesi dari kunci lama dan kunci baru.
4. Login berhasil maupun gagal dikirim ke `POST /admin/auth/events` dan dicatat di `audit_log` (`admin_login` / `admin_login_failed`) beserta IP dan user agent.
5. `proxy.ts` (Next.js 16 memakai nama `proxy`, bukan `middleware`; lihat `node_modules/next/dist/docs/01-app/01-getting-started/16-proxy.md`) memverifikasi tanda tangan dan `exp` di setiap rute kecuali `/login`. Kalau tidak sah, pengguna dialihkan ke `/login`.
6. "Keluar" menghapus cookie.

Sesi tidak disimpan di server, sama seperti sesi pengguna ([F10 §8](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/features/F10-dashboard-web.md)). Konsekuensinya, kamu tidak bisa mencabut satu sesi tertentu. Tombol darurat untuk semua sesi adalah **mengganti `ADMIN_SESSION_SECRET` lalu restart kontainer `admin`**: semua cookie langsung tidak sah. Ini memenuhi [06 §9](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/06-privasi-keamanan-pdp.md#9-penanganan-insiden): sesi bisa dicabut dalam hitungan menit.

### 3.3 Guard di API

- `AdminApiKeyGuard` membaca header `X-Admin-Key`, lalu membandingkan hash-nya dengan `ADMIN_API_KEY` (dan `ADMIN_API_KEY_PREVIOUS` kalau ada) secara timing-safe.
- Karena `SessionGuard` terpasang global lewat `APP_GUARD`, controller admin perlu `@Public()` sekaligus guard admin. Supaya tidak ada controller yang lupa salah satunya, gabungkan keduanya dalam satu dekorator `@AdminOnly()` (`applyDecorators(Public(), UseGuards(AdminApiKeyGuard), ApiExcludeController())`).
- Tambahkan satu unit test yang menelusuri semua rute berawalan `/admin` dan gagal kalau ada yang tidak memakai `AdminApiKeyGuard`. Tanpa test ini, satu controller baru yang lupa dekorator akan membuka data semua pengguna tanpa kunci apa pun.
- Setiap aksi tulis wajib membawa header `X-Admin-Actor: admin:<kid>` dari server Next.js. Nilai itu dipakai sebagai `actor` di `audit_log`.

### 3.4 Blokir di Caddy

`/admin/*` tidak boleh bisa dijangkau dari `api.satsy.id`, walaupun guard sudah ada. Guard adalah pertahanan pertama, blokir di Caddy adalah pertahanan kedua:

```caddy
api.satsy.id {
	@admin path /admin /admin/*
	respond @admin 404
	# ... blok yang sudah ada
}
```

### 3.5 Celah yang perlu ditutup: API key saja belum memenuhi 06 §8

[06 §8](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/06-privasi-keamanan-pdp.md#8-kontrol-akses-internal) mewajibkan akses produksi lewat autentikasi multi-faktor. API key adalah satu faktor saja. Admin app ini melihat data seluruh pengguna, jadi satu kunci yang bocor sama dengan kebocoran data. Login pakai API key tetap bisa dipertahankan asal ada satu lapisan lagi di depannya. Pilih salah satu, dari yang paling disarankan:

| Opsi | Cara | Kelebihan | Kekurangan |
|------|------|-----------|------------|
| **Tailscale** (disarankan) | `admin` tidak dipublikasikan di Caddy publik. Akses lewat `http://<vps>.tailnet:3000` atau Caddy yang hanya mendengarkan di IP Tailscale | Admin tidak terlihat dari internet sama sekali. Faktor kedua adalah perangkat yang login ke tailnet. Gratis, dan ada aplikasinya di ponsel | Perlu memasang Tailscale di VPS dan di perangkatmu |
| Cloudflare Access | DNS `admin.satsy.id` diproksikan Cloudflare, kebijakan: hanya emailmu, dengan OTP email atau Google | Bisa dibuka dari browser mana pun, dan ada MFA | DNS zona harus di Cloudflare. Caddy perlu menerima sertifikat Cloudflare atau DNS-01 |
| IP allowlist di Caddy | `@blocked not remote_ip <ip-rumah> <ip-kantor>` → `respond 403` | Paling sederhana | IP rumah di Indonesia sering berubah, dan tidak bisa dipakai dari ponsel di jalan |
| TOTP di halaman login | Setelah kunci, minta kode 6 digit (`ADMIN_TOTP_SECRET`) | Tetap di aplikasi | Menambah kode dan pustaka. Halaman login tetap terlihat dari internet |

## 4. Peta fitur

Navigasi samping, dikelompokkan per pertanyaan dari [§1](#1-tujuan-dan-batasan). Setiap subbagian mencantumkan isi layar, sumber datanya, aksi yang tersedia, dan status datanya: **ada** (bisa langsung dikueri), **perlu** (butuh perubahan di [§5](#5-prasyarat-data-yang-belum-ada)).

```
Ringkasan
─ Operasional ─────────
Kesehatan sistem
Antrian
Kanal
Pengingat
Ingest & file
Kalender
Email
─ Bisnis ──────────────
Pengguna
Pendapatan
Biaya AI
Agent & kualitas
Aktivasi & retensi
─ Keamanan ────────────
Audit log
Alert
```

### 4.1 Ringkasan

Layar pertama setelah login. Satu angka besar untuk hal yang paling butuh perhatian, sisanya tenang.

- **Status strip:** API, gateway, scheduler, agent-worker, ingest-worker, Postgres, Redis, Telegram, WAHA. Masing-masing hijau/kuning/merah **plus teks status** (warna bukan satu-satunya penanda).
- **Kartu angka hari ini** (zona `Asia/Jakarta`), masing-masing dengan pembanding kemarin dan 7 hari lalu:
  - Pendaftar baru, pengguna aktif harian (≥1 pesan masuk), pesan masuk, giliran AI
  - Pembayaran lunas (jumlah dan Rp), langganan aktif per paket, MRR
  - Biaya AI hari ini (Rp), biaya per pengguna berbayar aktif bulan ini dibanding target ≤ Rp12.000 ([01 §10](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/01-spesifikasi-produk.md#10-metrik-keberhasilan))
  - Pengingat terkirim hari ini dan persentase tepat waktu
- **Butuh perhatian:** alert yang sedang aktif, job gagal 1 jam terakhir, pembayaran `pending` yang lewat `expires_at` tanpa callback, koneksi kalender `needs_reauth`.
- Grafik 30 hari: pengguna aktif harian, pendaftar, dan pendapatan.

Sumber: gabungan endpoint lain, di-cache 60 detik. Status: sebagian **perlu** (heartbeat, biaya AI, rollup).

### 4.2 Kesehatan sistem

- **Proses:** tiap proses (`api`, `gateway`, `scheduler`, `agent-worker`, `ingest-worker`) menampilkan status heartbeat terakhir, uptime, RSS memory dibanding `mem_limit`, heap, versi image (git SHA), dan waktu start. **Perlu**: heartbeat ([§5.1](#51-heartbeat-proses)).
- **PostgreSQL:** ukuran database, 10 tabel terbesar (`pg_total_relation_size`), koneksi aktif/idle dibanding `max_connections`, cache hit ratio, transaksi terlama yang sedang berjalan, dan kueri paling lambat dari `pg_stat_statements` (hanya teks kueri yang sudah dinormalisasi, tanpa nilai parameter). **Ada**, kecuali `pg_stat_statements` yang perlu diaktifkan di image Postgres.
- **Redis:** `used_memory` dibanding `maxmemory`, jumlah key, status AOF, klien tersambung. **Ada** (`INFO`).
- **Disk & backup:** sisa disk VPS dan waktu backup terakhir yang berhasil beserta ukurannya. **Perlu**: `deploy/backup.sh` menulis penanda keberhasilan ([§5.6](#56-penanda-backup-dan-versi)).
- **Readiness:** hasil `/health/ready` API ditampilkan apa adanya.
- **Konfigurasi (baca saja):** `NODE_ENV`, provider AI, model yang dipakai, `AGENT_ROUTER_MODE` dan persentasenya, soft limit WhatsApp, TTL sesi. **Tidak pernah** menampilkan nilai rahasia. Kunci rahasia hanya ditampilkan sebagai "terpasang" atau "kosong".

### 4.3 Antrian

Enam antrian BullMQ: `reminders`, `agent`, `ingest`, `waha-inbox`, `calendar-sync`, `mail`.

- **Tabel antrian:** waiting, active, delayed, failed, completed (24 jam), status paused, dan umur job waiting tertua. Umur job tertua lebih berguna daripada jumlah job: 50 job waiting yang umurnya 2 detik itu wajar, sedangkan 3 job yang sudah menunggu 10 menit berarti worker macet.
- **Throughput:** job selesai per menit selama 1 jam terakhir, per antrian.
- **Daftar job gagal:** id, nama job, jumlah percobaan, `failedReason`, 10 baris pertama stack trace, waktu. Payload **tidak** ditampilkan utuh. Yang ditampilkan hanya key yang ada di whitelist per antrian (misalnya `userId`, `itemId`, `messageId`, `attachmentId`), karena payload `agent` dan `ingest` bisa membawa teks pengguna.
- **Aksi** (semua tercatat di audit): retry satu job, retry semua job gagal di satu antrian, hapus job, pause/resume antrian. Pause `reminders` meminta konfirmasi dengan mengetik nama antrian, karena pengingat yang tertahan adalah cacat produk ([02 §1](02-arsitektur-teknis.md#1-batasan-yang-membentuk-arsitektur)).

Sumber: `Queue.getJobCounts()`, `getJobs()`, dan metrics BullMQ. Status: **ada**.

### 4.4 Kanal

**Telegram**
- Hasil `getMe` (bot hidup, username) dan `getWebhookInfo`: `pending_update_count`, `last_error_date`, `last_error_message`. **Ada**.
- Pesan masuk/keluar per jam (24 jam) dari `messages.channel = 'telegram'`. **Ada**.
- Jumlah `channel_links` aktif. **Ada**.

**WhatsApp (WAHA)**
- Status sesi (`WORKING`, `SCAN_QR_CODE`, `FAILED`, `STOPPED`), nomor yang tersambung, dan sejak kapan. **Ada** (WAHA REST).
- **QR untuk scan ulang** ditampilkan langsung di layar kalau status `SCAN_QR_CODE`, jadi tidak perlu membuka `waha.satsy.id`.
- Pacer: pesan keluar jam ini dan hari ini dibanding `WHATSAPP_HOURLY_SOFT_LIMIT` dan `WHATSAPP_DAILY_SOFT_LIMIT`, serta panjang antrian `waha-inbox`. **Perlu**: pacer mengekspos hitungannya ke Redis kalau belum.
- Status mode gangguan dari `whatsapp-outage.service`: aktif atau tidak, sejak kapan, berapa pengguna yang sudah diberi tahu lewat email.
- **Aksi:** restart sesi WAHA (dengan konfirmasi).
- Nanti, setelah pool nomor [F12](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/features/F12-ketahanan-kanal-whatsapp.md) ada: tabel `wa_numbers` dengan status, `daily_sent`/`daily_limit`, `block_rate`, `reply_rate`, dan pengguna yang ditugaskan.

### 4.5 Pengingat

Pengingat adalah jalur kritis, jadi layar ini mengukur ketepatan waktu, bukan sekadar jumlah.

- **Jatuh tempo 1 jam ke depan:** jumlah per 5 menit (grafik batang), untuk melihat lonjakan.
- **Ketepatan waktu 24 jam / 7 hari:** distribusi keterlambatan `notified_at − (due_at − lead_minutes)` dalam p50, p95, p99, dan persentase ≤ 60 detik. **Ada**.
- **Terlewat:** pengingat `active`, `notified_at IS NULL`, dan jatuh tempo lebih dari 5 menit lalu (didukung indeks `idx_items_undelivered`). Tabel menampilkan item id, user id, keterlambatan, dan kanal. Judul pengingat **tidak** ditampilkan.
- **Pengguna yang pengingatnya dijeda** karena tidak aktif (`users.reminders_paused_at`, [F12 §6](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/features/F12-ketahanan-kanal-whatsapp.md)): jumlah dan daftar.
- Jumlah pengingat berulang aktif.
- **Aksi:** kirim ulang satu pengingat yang terlewat (enqueue ulang lewat `ReminderSchedulerService`), dan jalankan sweep pengingat terlewat untuk satu pengguna.

### 4.6 Ingest & file

- Job ingest per jenis (voice note, foto, PDF, link) dalam 24 jam dan 7 hari.
- `attachments.extraction_status`: pending/done/failed/skipped, dan rincian `extraction_error` (`too_long`, `too_large`, `quota`, `unsupported`, `unavailable`). [F02 §12](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/features/F02-smart-capture.md) menargetkan capture yang tidak jadi apa-apa sama dengan nol, dan angka ini yang membuktikannya. **Ada**.
- Attachment yang `pending` lebih dari 10 menit (ingest macet).
- Detik STT bulan ini (`usage_counters.stt_seconds`) dan `file_reads`. **Ada**.
- **Penyimpanan:** total `size_bytes` per paket, 20 pengguna dengan penyimpanan terbesar (user id dan ukuran saja), dan pertumbuhan per hari.
- **Retensi penyimpanan:** pengguna dengan `storage_purge_at` dalam 7 hari ke depan, status peringatan (`storage_purge_warned_at`, `storage_purge_final_warning_at`), dan objek yang dihapus minggu ini.
- Jenis MIME yang paling sering ditolak `unsupported`, sebagai sinyal fitur apa yang diminta pengguna.

### 4.7 Kalender

- `calendar_connections` per status (`active`, `needs_reauth`, `disconnected`, `paused`). **Ada**.
- Watch channel yang kedaluwarsa dalam 24 jam (`watch_expires_at`), karena watch yang lupa diperpanjang membuat sinkronisasi diam-diam berhenti.
- Rincian `last_error_code` dan jeda sinkronisasi (`now − last_synced_at`) p95.
- Job `calendar-sync` gagal (tautan ke layar Antrian).

### 4.8 Email

- Jumlah terkirim/gagal per template per hari. Tag dari `mailMessage` bisa jadi kunci pengelompokan. **Perlu**: mencatat hasil kirim (id Resend, tag, status) di tabel kecil `mail_events`, atau minimal menghitung dari job `mail` yang completed/failed.
- Nanti: webhook Resend untuk bounce dan complaint.

### 4.9 Pengguna

Layar yang paling sering dibuka untuk dukungan.

**Daftar**
- Cari berdasarkan email, user id, username Telegram, atau channel user id.
- Filter: paket (`free`/`trial`/`pro`/`max`), kanal utama, sudah onboarding atau belum, langkah onboarding, pengingat dijeda, dibatalkan (`plan_canceled_at`), rentang tanggal daftar, aktif terakhir.
- Kolom: email, nama tampilan, paket dan tanggal berakhir, kanal, daftar, aktif terakhir, giliran AI bulan ini.
- Ekspor CSV hasil filter (tercatat di audit sebagai `admin_export`).

**Detail pengguna** (setiap kali dibuka tercatat `admin_read` dengan target `user:<id>`, supaya [06 §9](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/06-privasi-keamanan-pdp.md#9-penanganan-insiden) bisa menjawab "data siapa yang dilihat")
- **Profil:** id, email, nama, zona waktu, locale, persona, tanggal daftar, `onboarded_at`, `onboarding_step`, aktif terakhir.
- **Paket:** paket, `plan_expires_at`, `plan_canceled_at`, `trial_used_at`, baris `subscriptions` (harga terkunci, periode), riwayat `payments`.
- **Kanal:** `channel_links` (kanal, username, terverifikasi, aktif), koneksi kalender dan statusnya.
- **Pemakaian:** `usage_counters` hari ini dan bulan ini dibanding batas paket dari `plan.ts`, ditampilkan sebagai bar. Tambahkan penanda kalau pengguna sudah melewati batas wajar pakai dan sedang memakai model degraded.
- **Isi akun, hanya hitungan:** item per jenis dan status, jumlah memori per `kind`, jumlah file dan total ukuran, jumlah folder.
- **Agent:** giliran 30 hari, giliran dengan `failures > 0`, giliran yang belum selesai, token dan biaya 30 hari.
- **Audit:** 50 entri `audit_log` terakhir untuk user ini.

**Aksi** (masing-masing wajib mengisi alasan, tercatat di audit dengan nilai sebelum dan sesudah):

| Aksi | Lewat | Konfirmasi |
|------|-------|-----------|
| Beri atau perpanjang paket (kompensasi, tester beta) | `BillingService` | Pilih paket dan jumlah hari |
| Reset trial (`trial_used_at = null`) | `UsersService` | Biasa |
| Lanjutkan pengingat yang dijeda | Service pengingat (menjadwalkan ulang) | Biasa |
| Putuskan tautan kanal | `ChannelLinkingService` | Biasa |
| Cek ulang pembayaran ke Tripay | `TripayGateway` | Biasa |
| Cabut semua sesi web pengguna | **Perlu** `users.sessions_valid_after` ([§5.5](#55-pencabutan-sesi-pengguna)) | Biasa |
| Hapus akun | `DataPrivacyService` (jalur yang sama dengan permintaan pengguna, termasuk objek S3) | Ketik email pengguna |

Yang sengaja **tidak** ada: mengedit item, memori, atau pesan pengguna, dan login sebagai pengguna (impersonation). Keduanya memberi akses ke isi data tanpa izin pengguna.

### 4.10 Pendapatan

- **MRR:** jumlah `subscriptions.price_idr` untuk yang `active`, dengan paket tahunan dibagi 12. Dirinci per paket (`pro_monthly`, `pro_yearly`, `max_monthly`, `max_yearly`).
- **Pendapatan:** pembayaran `paid` per hari/minggu/bulan (Rp), dirinci per `kind` (`purchase` / `upgrade`) dan per metode (`qris2`, `briva`, `dana`, dan seterusnya).
- **Pembayaran:** tabel dengan filter status (`pending`, `paid`, `failed`, `expired`, `refunded`), metode, dan rentang tanggal. Kolom: waktu, user, paket, nominal, metode, `gateway_order_id`, `gateway_reference`, `paid_at`.
- **Funnel pembayaran:** dibuat → lunas dan dibuat → kedaluwarsa, per metode. Metode dengan tingkat kedaluwarsa tinggi menandakan instruksi bayar yang membingungkan.
- **Langganan:** berakhir dalam 7 hari (belum diperpanjang), dibatalkan bulan ini (`plan_canceled_at`), `past_due`, upgrade Pro → Max bulan ini.
- **Konversi:** trial → berbayar (dari `trial_used_at` ke pembayaran pertama), gratis → berbayar dibanding target ≥ 8% ([01 §10](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/01-spesifikasi-produk.md#10-metrik-keberhasilan)).
- **Anomali:** pembayaran `paid` yang tidak diikuti perubahan `users.plan`, dan pembayaran `pending` yang lewat `expires_at` lebih dari 1 jam tanpa callback. Keduanya tanda callback Tripay gagal.

Status: **ada**, kecuali konversi per kohort yang lebih murah dihitung dari rollup.

### 4.11 Biaya AI

Biaya AI adalah biaya variabel terbesar ([02 §1](02-arsitektur-teknis.md#1-batasan-yang-membentuk-arsitektur)), jadi layar ini harus bisa dipercaya sampai rupiahnya.

- Token input, cached, dan output per hari, per model. Cache hit ratio (`cache_read_tokens / tokens_in`). Kalau rasio turun tiba-tiba, biasanya urutan prompt berubah dan caching rusak ([04](04-desain-ai-agent.md)).
- Biaya per hari (USD dan Rp) per sumber: agent, semantic router, speech-to-text, vision/file reader, embedding.
- Biaya per pengguna berbayar aktif bulan ini dibanding target ≤ Rp12.000, dan margin kotor per pengguna Pro dibanding target ≥ 50%.
- 20 pengguna termahal bulan ini: user id, paket, giliran, biaya, dan persentase dari harga paketnya.
- Pengguna yang mendekati batas wajar pakai (≥ 80% dari 400 giliran Pro / 700 giliran Max) dan yang sudah diturunkan ke model degraded.
- Proyeksi biaya akhir bulan dari laju 7 hari terakhir.

Status: **perlu**. Token agent sudah tersimpan di `messages.tokens_in/out/cache_read_tokens`, tetapi `cost_micro_usd` belum pernah diisi, token semantic router hanya masuk log, dan STT, vision, serta embedding tidak tercatat sama sekali ([§5.2](#52-biaya-ai-yang-lengkap)).

### 4.12 Agent & kualitas

- Giliran per jam, giliran gagal (`agent_turns.failures > 0`), dan giliran yang belum selesai lebih dari 2 menit (`completed_at IS NULL`). Giliran macet berarti pengguna menunggu balasan yang tidak pernah datang. **Ada**.
- Latensi giliran p50/p95 dari pesan masuk sampai balasan terkirim. **Perlu** kolom `latency_ms` ([§5.3](#53-telemetri-agent)).
- **Semantic router:** mode (`off`/`shadow`/`enforce`), persentase, tingkat kegagalan klasifikasi, tingkat divergensi di mode shadow, distribusi `scope` dan `effort`. **Perlu**: saat ini hanya ada di log JSON.
- **Tool:** jumlah pemanggilan per tool (`create_item`, `search_memory`, dan seterusnya), tingkat `blocked`, latensi p95. **Perlu**: `tool-log.ts` sudah membentuk barisnya, tinggal disimpan sebagai agregat.
- Jumlah balasan penolakan (`refusals`) per hari.

Semua di layar ini memakai hitungan dan id, tanpa argumen tool dan tanpa isi balasan. `AGENT_TOOL_LOG_PAYLOAD` tetap mati di produksi.

### 4.13 Aktivasi & retensi

Mengukur metrik di [01 §10](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/01-spesifikasi-produk.md#10-metrik-keberhasilan) dan membandingkannya dengan target.

- **Funnel onboarding:** daftar → survey → pilih paket → tautkan kanal → pesan pertama → capture pertama. Konversi per langkah per minggu.
- **Waktu ke capture pertama** sejak kanal ditautkan: median dan persentase < 60 detik.
- **Pengguna dengan ≥ 3 capture di hari pertama** dibanding target ≥ 60%.
- **Kohort retensi:** tabel minggu daftar × D1/D7/D30 (aktif = ≥ 1 pesan masuk). Target D1 ≥ 60%, D7 ≥ 40%, D30 ≥ 25%.
- **Pengguna aktif:** harian, mingguan, bulanan, dan rasio DAU/MAU.
- **Pemakaian fitur:** item dibuat per jenis per hari, voice note, foto, PDF, link, pencarian memori, dan file diunduh.
- **Distribusi:** kanal utama, locale, zona waktu, persona, dan jawaban survey onboarding.

Status: **perlu** tabel rollup harian ([§5.4](#54-rollup-harian)). Retensi kohort dari `messages` langsung akan full scan setiap buka halaman.

### 4.14 Audit log

- Tabel `audit_log` dengan filter actor (`user`, `system`, `admin:*`), action, user id, dan rentang tanggal.
- Tampilan metadata JSON per baris.
- Ringkasan: permintaan ekspor dan penghapusan data per minggu, dan semua aksi admin 30 hari terakhir.
- Ekspor CSV untuk kebutuhan insiden.

`AUDIT_ACTIONS` di `audit-log.entity.ts` perlu ditambah: `admin_login`, `admin_login_failed`, `admin_action`, `admin_export`.

### 4.15 Alert

Monitoring yang hanya berupa layar baru berguna kalau layarnya sedang dibuka. Alert mengirim pesan ke **chat Telegram admin** (`ADMIN_ALERT_TELEGRAM_CHAT_ID`, memakai bot yang sama) saat ambang terlewati. Evaluasinya jalan di proses `scheduler` setiap menit.

| Alert | Ambang awal | Tingkat |
|-------|-------------|---------|
| Heartbeat proses hilang | > 60 detik | Kritis |
| Sesi WAHA bukan `WORKING` | > 2 menit | Kritis |
| Pengingat terlewat | ≥ 1 yang telat > 5 menit | Kritis |
| Job waiting tertua di `agent` atau `reminders` | > 2 menit | Kritis |
| Job gagal per antrian | > 10 dalam 15 menit | Peringatan |
| Giliran agent macet | ≥ 3 dengan umur > 2 menit | Peringatan |
| Webhook Telegram `pending_update_count` | > 100 | Peringatan |
| Pembayaran lunas tanpa perubahan paket | ≥ 1 | Kritis |
| Biaya AI hari ini | > anggaran harian (`ADMIN_AI_DAILY_BUDGET_USD`) | Peringatan |
| Disk VPS | > 80% | Peringatan |
| Backup terakhir | > 26 jam | Kritis |
| Login admin gagal | ≥ 5 dalam 15 menit | Peringatan |
| Watch kalender kedaluwarsa tanpa diperpanjang | ≥ 1 | Peringatan |
| Pesan WhatsApp keluar jam ini | > 90% soft limit | Peringatan |

Aturan pengiriman: satu pesan saat alert mulai, satu pesan saat pulih, dan pengingat ulang setiap 30 menit selama masih aktif. Tanpa aturan ini, alert yang berbunyi setiap menit akan cepat di-mute, lalu alert yang penting ikut terlewat.

Layar Alert menampilkan alert aktif, riwayat 7 hari, dan tombol "diamkan 1 jam" per alert. Ambangnya disimpan di env dulu. Tabel pengaturan baru dibutuhkan kalau ambangnya ternyata sering diubah.

### 4.16 Akses dukungan dengan izin (fase 3)

Satu-satunya jalan untuk melihat isi data, sesuai [06 §8](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/06-privasi-keamanan-pdp.md#8-kontrol-akses-internal):

1. Pengguna memberi izin lewat chat atau dashboard ("izinkan tim satsy melihat datamu selama 24 jam untuk laporan ini").
2. Tercatat di tabel `support_grants (user_id, scope, reason, granted_at, expires_at, revoked_at)` dan di `audit_log` sebagai `consent_change`.
3. Selama izin aktif, detail pengguna menampilkan tab "Isi" (item, memori, pesan 7 hari terakhir). Setiap pembukaan tercatat `admin_read` dengan daftar id yang dilihat.
4. Izin kedaluwarsa otomatis dalam 24 jam dan bisa dicabut pengguna kapan saja.

## 5. Prasyarat data yang belum ada

Perubahan di sisi API yang harus ada sebelum layar terkait bisa jujur. Urutannya sesuai prioritas.

### 5.1 Heartbeat proses

Worker (`scheduler`, `agent-worker`, `ingest-worker`) tidak punya port HTTP, jadi status hidupnya tidak bisa dicek dari luar. Setiap proses menulis ke Redis setiap 15 detik:

```
SET satsy:heartbeat:<proses>:<hostname> '{"pid":..,"startedAt":..,"rssBytes":..,"heapUsedBytes":..,"version":"<git-sha>"}' EX 45
```

Satu `HeartbeatService` kecil di `src/services/` yang dipasang di kelima entrypoint. Admin membaca `SCAN satsy:heartbeat:*`. Key yang hilang berarti prosesnya mati atau macet.

### 5.2 Biaya AI yang lengkap

1. **Tabel harga di config:** `AI_PRICING` berupa JSON per model (USD per 1 juta token untuk input, cached input, dan output; per menit untuk STT). Tambahkan juga `USD_IDR_RATE`. Harga berubah, jadi harga diambil dari config, bukan ditanam di kode.
2. **Isi `messages.cost_micro_usd`** saat balasan disimpan di `conversation-worker.service.ts`. Kolomnya sudah ada, hanya belum diisi.
3. **Tabel baru `ai_usage_events`** untuk pemanggilan AI yang bukan balasan agent:

```sql
CREATE TABLE ai_usage_events (
  id              BIGSERIAL PRIMARY KEY,
  user_id         UUID,                 -- tanpa FK: biaya tetap tercatat setelah akun dihapus
  source          TEXT NOT NULL,        -- router | transcribe | vision | file_read | embedding | agent
  model           TEXT NOT NULL,
  tokens_in       INTEGER NOT NULL DEFAULT 0,
  tokens_cached   INTEGER NOT NULL DEFAULT 0,
  tokens_out      INTEGER NOT NULL DEFAULT 0,
  audio_seconds   INTEGER,
  cost_micro_usd  BIGINT NOT NULL,
  ref_id          UUID,                 -- message_id / attachment_id
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_ai_usage_time ON ai_usage_events (created_at);
CREATE INDEX idx_ai_usage_user_time ON ai_usage_events (user_id, created_at);
```

Pertimbangan: kalau semua biaya (termasuk agent) masuk ke tabel ini, kolom biaya di `messages` jadi duplikat. Menulis ke keduanya tetap dianjurkan, karena `messages` menjawab "berapa biaya balasan ini" dan tabel ini menjawab "berapa biaya hari ini" tanpa join.

### 5.3 Telemetri agent

- `agent_turns.latency_ms` (dari `inbound message.created_at` sampai `completed_at`) dan `agent_turns.model`.
- Agregat router dan tool: tabel `agent_metrics_hourly (hour, key, count, blocked, latency_p95_ms)` yang diisi dari penghitung di memori dan di-flush setiap menit. Alternatifnya, tambahkan kolom `router_scope`, `router_failed`, dan `tool_calls JSONB` (nama tool dan latensi saja) di `agent_turns`. Pilihan kedua lebih sederhana dan cukup untuk volume beta.

### 5.4 Rollup harian

Tabel `metrics_daily (date, metric, dimension, value)` yang diisi job di `scheduler` pukul 00.15 WIB untuk hari sebelumnya, dan bisa diisi ulang untuk rentang tanggal tertentu (`backfill`):

- `dau`, `signups`, `onboarded`, `first_capture`, `captures_day1_ge3`
- `retention_d1/d7/d30` per kohort
- `revenue_idr` per metode, `payments_created/paid/expired`
- `ai_cost_micro_usd` per sumber, `ai_turns`
- `items_created` per jenis, `attachments` per jenis, `reminders_sent`, `reminders_late`

Angka *hari ini* tetap dihitung langsung dan di-cache 60 detik. Rollup hanya untuk hari yang sudah lewat, jadi nilainya tidak berubah dan aman di-cache lama.

Untuk pengguna aktif, tambahkan `users.last_seen_at` yang diperbarui gateway saat pesan masuk, maksimal sekali per 5 menit per pengguna. Dengan kolom ini, "aktif terakhir" di daftar pengguna tidak perlu subquery `MAX(messages.created_at)` untuk setiap baris.

### 5.5 Pencabutan sesi pengguna

Sesi pengguna berupa cookie bertanda tangan tanpa baris di server (`session.service.ts`), jadi cookie yang dicuri tetap sah sampai kedaluwarsa. Tambahkan `users.sessions_valid_after TIMESTAMPTZ`: `SessionGuard` menolak cookie dengan `iat` lebih lama dari nilai ini. Satu kolom dan satu perbandingan, tanpa tabel sesi.

### 5.6 Penanda backup dan versi

- `deploy/backup.sh` menulis `{ finishedAt, sizeBytes, file }` ke `/var/lib/satsy/backup-last.json` (di-mount read-only ke kontainer `api`) atau langsung ke Redis setelah berhasil.
- Pipeline CI memasang `APP_VERSION=<git-sha>` sebagai env di setiap image, supaya heartbeat dan layar sistem bisa menunjukkan versi yang sedang berjalan.

### 5.7 Opsional tapi disarankan: role database baca-saja

Batasan metadata di [§1](#1-tujuan-dan-batasan) saat ini hanya dijaga code review. Supaya dijaga database, kueri baca admin memakai koneksi TypeORM kedua dengan role `satsy_admin_ro` yang diberi `GRANT SELECT` per kolom, dan kolom isi dikecualikan:

| Tabel | Kolom yang **tidak** diberi akses |
|-------|------------------------------------|
| `messages` | `content`, `media_refs` |
| `memories` | `content`, `summary`, `embedding` |
| `items` | `title`, `body` |
| `attachments` | `filename`, `extracted_text`, `channel_media_id` |
| `calendar_connections` | `encrypted_refresh_token`, `sync_token` |
| `agent_turns` | `reply` |

Kueri yang tidak sengaja memilih `messages.content` akan gagal dengan `permission denied`, bukan diam-diam menampilkan isi pesan. Aksi tulis tetap memakai koneksi utama lewat service.

## 6. Backend: modul `admin` di API

Mengikuti tata letak *large module (grouped)* di [`projects/api/CLAUDE.md`](../projects/api/CLAUDE.md):

```
src/modules/admin/
├── admin.module.ts
├── controllers/
│   ├── admin-overview.controller.ts
│   ├── admin-users.controller.ts
│   ├── admin-billing.controller.ts
│   ├── admin-ai.controller.ts
│   ├── admin-reminders.controller.ts
│   ├── admin-queues.controller.ts
│   ├── admin-channels.controller.ts
│   ├── admin-storage.controller.ts      # ingest, file, retensi
│   ├── admin-calendar.controller.ts
│   ├── admin-system.controller.ts
│   ├── admin-metrics.controller.ts      # aktivasi, retensi, fitur
│   ├── admin-alerts.controller.ts
│   └── admin-audit.controller.ts
├── services/                             # satu per controller + admin-cache.service.ts
├── dto/                                  # filter-*.dto.ts, grant-plan.dto.ts, ...
├── guards/admin-api-key.guard.ts
├── decorators/admin-only.decorator.ts
│               admin-actor.decorator.ts
├── mappers/                              # entity → respons, tempat kolom isi dibuang
├── constants/queue-payload-whitelist.constant.ts
└── __tests__/
    ├── admin-api-key.guard.spec.ts
    └── admin-routes-guarded.spec.ts
```

Job alert dan rollup ada di `src/jobs/admin-alerts/` dan `src/jobs/metrics-rollup/`, lalu didaftarkan ke `scheduler.module.ts`.

### 6.1 Endpoint

Semua endpoint berada di bawah prefix API yang sudah ada. Endpoint tulis wajib membawa `reason` di body.

| Metode | Path | Isi |
|--------|------|-----|
| POST | `/admin/auth/events` | Catat login berhasil/gagal dari server admin |
| GET | `/admin/overview` | Kartu ringkasan dan status strip |
| GET | `/admin/system/processes` | Heartbeat semua proses |
| GET | `/admin/system/database` | Ukuran, tabel terbesar, koneksi, kueri lambat |
| GET | `/admin/system/redis` | `INFO` yang relevan |
| GET | `/admin/system/backup` | Backup terakhir, disk |
| GET | `/admin/system/config` | Konfigurasi non-rahasia |
| GET | `/admin/queues` | Hitungan semua antrian |
| GET | `/admin/queues/:name/jobs?state=failed&page=` | Daftar job, payload disaring |
| POST | `/admin/queues/:name/jobs/:id/retry` | Retry satu job |
| POST | `/admin/queues/:name/retry-failed` | Retry semua job gagal |
| POST | `/admin/queues/:name/pause` · `/resume` | Pause/resume |
| DELETE | `/admin/queues/:name/jobs/:id` | Hapus job |
| GET | `/admin/channels/telegram` | `getMe`, `getWebhookInfo`, volume |
| GET | `/admin/channels/whatsapp` | Status sesi, pacer, outage |
| GET | `/admin/channels/whatsapp/qr` | QR saat `SCAN_QR_CODE` |
| POST | `/admin/channels/whatsapp/restart` | Restart sesi |
| GET | `/admin/reminders/summary` | Jatuh tempo, ketepatan, dijeda |
| GET | `/admin/reminders/missed` | Pengingat terlewat |
| POST | `/admin/reminders/:itemId/redeliver` | Kirim ulang |
| GET | `/admin/storage/summary` | Ingest, extraction error, penyimpanan |
| GET | `/admin/storage/purge-schedule` | Retensi yang akan jalan |
| GET | `/admin/calendar/summary` | Koneksi, watch, error |
| GET | `/admin/users?q=&plan=&channel=&onboarded=&paused=&from=&to=&page=` | Daftar pengguna |
| GET | `/admin/users/:id` | Detail (mencatat `admin_read`) |
| GET | `/admin/users/:id/audit` | Audit per pengguna |
| POST | `/admin/users/:id/plan` | Beri/perpanjang paket |
| POST | `/admin/users/:id/trial/reset` | Reset trial |
| POST | `/admin/users/:id/reminders/resume` | Lanjutkan pengingat |
| POST | `/admin/users/:id/channels/:linkId/unlink` | Putuskan kanal |
| POST | `/admin/users/:id/sessions/revoke` | Cabut sesi web |
| DELETE | `/admin/users/:id` | Hapus akun (body: `confirmEmail`, `reason`) |
| GET | `/admin/billing/summary` | MRR, pendapatan, konversi |
| GET | `/admin/billing/payments?status=&method=&from=&to=` | Daftar pembayaran |
| GET | `/admin/billing/subscriptions?expiring=7d` | Langganan akan berakhir |
| GET | `/admin/billing/anomalies` | Lunas tanpa perubahan paket, pending tanpa callback |
| POST | `/admin/billing/payments/:id/recheck` | Cek ulang ke Tripay |
| GET | `/admin/ai/cost?from=&to=&groupBy=day\|model\|source` | Biaya |
| GET | `/admin/ai/top-users?month=` | Pengguna termahal |
| GET | `/admin/ai/agent?from=&to=` | Giliran, gagal, macet, latensi, router, tool |
| GET | `/admin/metrics/activation` | Funnel, waktu ke capture pertama |
| GET | `/admin/metrics/retention` | Kohort |
| GET | `/admin/metrics/features` | Pemakaian fitur |
| GET | `/admin/alerts` · `/admin/alerts/history` | Alert aktif dan riwayat |
| POST | `/admin/alerts/:key/silence` | Diamkan 1 jam |
| GET | `/admin/audit?actor=&action=&userId=&from=&to=` | Audit log |

### 6.2 Aturan implementasi

- **Kolom isi dibuang di mapper**, bukan di frontend. Respons API admin tidak pernah membawa kolom dari tabel [§5.7](#57-opsional-tapi-disarankan-role-database-baca-saja), walaupun frontend tidak menampilkannya.
- **Kueri lintas pengguna** tidak memakai `ScopedRepository`, karena repository itu justru ada untuk memaksa filter per pemilik. Kueri admin ditulis di service admin memakai `DataSource` atau QueryBuilder, dan hanya di modul ini.
- **Paginasi wajib** di semua daftar (default 50, maksimum 200). Rentang tanggal default 7 hari, maksimum 90 hari untuk kueri langsung. Rentang yang lebih panjang memakai rollup.
- **Cache Redis** di `admin-cache.service.ts` dengan key `satsy:admin:cache:<endpoint>:<hash-query>` dan TTL 30–60 detik untuk endpoint ringkasan. Detail pengguna dan daftar job tidak di-cache.
- **Setiap aksi tulis** memanggil `AuditLogService.record({ actor: 'admin:<kid>', action: 'admin_action', target, metadata: { op, reason, before, after } })`. Berbeda dari kebiasaan di `AuditLogService` yang menelan kegagalan audit, aksi admin **dibatalkan** kalau audit gagal ditulis. Aksi admin tanpa jejak lebih berbahaya daripada aksi admin yang tertunda.
- **Timeout panggilan eksternal** (Telegram, WAHA, Tripay) 3 detik. Layar kanal harus tetap terbuka walaupun WAHA sedang mati, karena justru saat itulah layar ini dibutuhkan.

## 7. Frontend: `projects/admin`

### 7.1 Stack

Sama dengan `projects/app` supaya tidak ada toolchain kedua: Next.js 16 (App Router), React 19, Tailwind 4, shadcn, `@tanstack/react-query`, `date-fns`, `lucide-react`, `sonner`.

Dependensi baru yang perlu disetujui dulu ([`projects/app/CLAUDE.md`](../projects/app/CLAUDE.md) melarang dependensi UI baru tanpa bertanya):

| Paket | Untuk | Alternatif tanpa dependensi |
|-------|-------|-----------------------------|
| `recharts` (lewat komponen `chart` shadcn) | Grafik garis dan batang | SVG tulis tangan untuk sparkline saja |
| `@tanstack/react-table` | Tabel dengan sort, filter, dan paginasi server | Tabel shadcn biasa dengan paginasi manual |

### 7.2 Struktur

```
projects/admin/
├── proxy.ts                         # verifikasi cookie satsy_admin
├── app/
│   ├── login/page.tsx
│   ├── (admin)/
│   │   ├── layout.tsx               # sidebar + header (status strip ringkas)
│   │   ├── page.tsx                 # Ringkasan
│   │   ├── sistem/page.tsx
│   │   ├── antrian/page.tsx
│   │   ├── antrian/[name]/page.tsx
│   │   ├── kanal/page.tsx
│   │   ├── pengingat/page.tsx
│   │   ├── file/page.tsx
│   │   ├── kalender/page.tsx
│   │   ├── email/page.tsx
│   │   ├── pengguna/page.tsx
│   │   ├── pengguna/[id]/page.tsx
│   │   ├── pendapatan/page.tsx
│   │   ├── biaya-ai/page.tsx
│   │   ├── agent/page.tsx
│   │   ├── retensi/page.tsx
│   │   ├── audit/page.tsx
│   │   └── alert/page.tsx
│   └── api/[...path]/route.ts       # proxy tipis ke ADMIN_API_URL, menambah X-Admin-Key dan X-Admin-Actor
├── components/
│   ├── ui/                          # shadcn
│   ├── stat-card.tsx
│   ├── status-pill.tsx              # ikon + teks + warna
│   ├── data-table.tsx
│   ├── time-series-chart.tsx
│   ├── confirm-action-dialog.tsx    # alasan wajib, ketik-untuk-konfirmasi opsional
│   └── date-range-picker.tsx
└── lib/
    ├── session.ts                   # sign/verify cookie (node:crypto HMAC)
    ├── login-rate-limit.ts
    ├── admin-api.ts                 # fetch server-side ke API
    └── format.ts                    # Rp, USD, durasi, zona Asia/Jakarta
```

Route handler `api/[...path]` ada supaya komponen klien (React Query dengan polling) bisa meminta data tanpa memegang API key. Handler memverifikasi cookie, meneruskan hanya metode dan path yang diawali `/admin/`, lalu menambahkan header kunci di sisi server.

### 7.3 Pola UI

- **Token visual mengikuti [`projects/app/CLAUDE.md`](../projects/app/CLAUDE.md)** (palet, font, radius, dark mode), tetapi tanpa maskot: panduan itu melarang maskot di dashboard padat data dan tabel. Bahasa Indonesia, sentence case.
- **Polling:** Ringkasan, Sistem, Antrian, dan Kanal di-refresh setiap 15 detik lewat `refetchInterval`, dan berhenti saat tab tidak aktif. Layar bisnis tidak perlu polling.
- **Waktu** selalu ditampilkan di `Asia/Jakarta` dengan keterangan "WIB", plus waktu relatif ("3 menit lalu") untuk heartbeat dan job.
- **Status** selalu berupa ikon + teks + warna, tidak pernah warna saja.
- **Aksi berbahaya** memakai `confirm-action-dialog` yang mewajibkan alasan. Hapus akun dan pause `reminders` juga meminta nama target diketik ulang.
- **Angka** memakai `tabular-nums`. Rupiah ditulis `Rp1.234.567`, USD dengan 4 desimal untuk biaya per giliran.
- **Mobile:** Ringkasan, Kanal (termasuk QR), dan Alert harus nyaman di 360px, karena ketiganya yang akan dibuka dari ponsel saat ada alert. Tabel boleh scroll horizontal.
- **Empty state** berupa satu kalimat yang menjelaskan kenapa kosong ("Belum ada job gagal dalam 24 jam"), tanpa ilustrasi.

## 8. Deployment

Tambahan di `deploy/docker-compose.prod.yml`:

```yaml
admin:
  image: ghcr.io/<org>/satsy-admin:${APP_VERSION}
  restart: unless-stopped
  networks: [satsy]
  mem_limit: 256m
  environment:
    NODE_OPTIONS: --max-old-space-size=180
    ADMIN_API_URL: http://api:3100
  env_file: ./env/admin.env      # ADMIN_LOGIN_KEY, ADMIN_SESSION_SECRET, ADMIN_API_KEY
```

- **Caddy:** blok `admin.satsy.id` → `admin:3000` dengan `import keamanan`, `X-Frame-Options DENY`, `X-Robots-Tag "noindex, nofollow"`, dan lapisan jaringan dari [§3.5](#35-celah-yang-perlu-ditutup-api-key-saja-belum-memenuhi-06-8). Tambahkan blokir `/admin/*` di `api.satsy.id` ([§3.4](#34-blokir-di-caddy)).
- **DNS:** record A `admin.satsy.id` hanya kalau memilih Cloudflare Access atau IP allowlist. Dengan Tailscale, record ini tidak dibuat.
- **CI:** job build image `admin` di pipeline yang sama dengan `web`, lalu `deploy.sh` ikut menarik image-nya.
- **Anggaran memori:** +256 MB. Total plafon di tabel [08 §4](08-deployment.md#4-anggaran-memori) naik dari 7.1 GB menjadi ±7.35 GB + OS. Masih muat, tetapi sisa ruangnya makin tipis setelah `document-worker` ada. Kalau nanti sempit, `admin` bisa dijalankan hanya saat dibutuhkan (`docker compose up -d admin`), karena ia tidak ada di jalur pengguna.
- **Env API:** `ADMIN_API_KEY`, `ADMIN_ALERT_TELEGRAM_CHAT_ID`, `ADMIN_AI_DAILY_BUDGET_USD`, `AI_PRICING`, `USD_IDR_RATE`, dan ditambahkan juga ke `deploy/env-example` serta `projects/api/.env.example`.

## 9. Fase pengerjaan

Setiap fase bisa dirilis sendiri. Fase 1 sudah menjawab pertanyaan "apakah sistemnya sehat" dan "siapa penggunanya", dan itu yang paling dibutuhkan selama beta.

### Fase 0: fondasi dan prasyarat

- [ ] Env `ADMIN_*` di `env.validation.ts` dan `configuration.ts`, gagal tertutup di produksi
- [ ] `AdminApiKeyGuard`, `@AdminOnly()`, dan test semua rute `/admin` terlindungi
- [ ] Blokir `/admin/*` di Caddy `api.satsy.id`
- [ ] `AUDIT_ACTIONS` ditambah `admin_login`, `admin_login_failed`, `admin_action`, `admin_export`
- [ ] Heartbeat di kelima proses + `APP_VERSION` dari CI ([§5.1](#51-heartbeat-proses), [§5.6](#56-penanda-backup-dan-versi))
- [ ] `users.last_seen_at` ([§5.4](#54-rollup-harian))
- [ ] Penanda backup terakhir ([§5.6](#56-penanda-backup-dan-versi))
- [ ] Scaffold `projects/admin`: login, cookie, `proxy.ts`, rate limit, layout, route handler proxy
- [ ] Lapisan jaringan: Tailscale atau alternatifnya ([§3.5](#35-celah-yang-perlu-ditutup-api-key-saja-belum-memenuhi-06-8))

### Fase 1: MVP operasional

- [ ] Ringkasan (versi awal tanpa biaya AI dan tren rollup)
- [ ] Kesehatan sistem: proses, Postgres, Redis, backup, konfigurasi
- [ ] Antrian: hitungan, job gagal dengan payload disaring, retry/pause/resume
- [ ] Kanal: Telegram, WAHA (status, QR, restart)
- [ ] Pengingat: ketepatan waktu, terlewat, kirim ulang
- [ ] Pengguna: daftar + detail baca-saja (mencatat `admin_read`)
- [ ] Audit log
- [ ] Alert kritis ke Telegram: heartbeat, WAHA, pengingat terlewat, antrian macet, backup

### Fase 2: bisnis dan aksi

- [ ] Biaya AI lengkap: `AI_PRICING`, `cost_micro_usd`, `ai_usage_events` ([§5.2](#52-biaya-ai-yang-lengkap))
- [ ] Layar Biaya AI
- [ ] Layar Pendapatan + anomali pembayaran + cek ulang Tripay
- [ ] Aksi pengguna: beri paket, reset trial, lanjutkan pengingat, putuskan kanal, hapus akun
- [ ] `users.sessions_valid_after` + aksi cabut sesi ([§5.5](#55-pencabutan-sesi-pengguna))
- [ ] Ingest & file, Kalender, Email (`mail_events`)
- [ ] Telemetri agent: `latency_ms`, router, tool ([§5.3](#53-telemetri-agent)) + layar Agent & kualitas
- [ ] Alert peringatan lainnya + layar Alert (diamkan, riwayat)
- [ ] Role database `satsy_admin_ro` ([§5.7](#57-opsional-tapi-disarankan-role-database-baca-saja))

### Fase 3: analitik dan dukungan

- [ ] `metrics_daily` + job rollup + backfill ([§5.4](#54-rollup-harian))
- [ ] Aktivasi & retensi: funnel, kohort, pemakaian fitur
- [ ] Tren 30/90 hari di Ringkasan, Pendapatan, dan Biaya AI
- [ ] Akses dukungan dengan izin ([§4.16](#416-akses-dukungan-dengan-izin-fase-3))
- [ ] Pool nomor WhatsApp begitu [F12](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/features/F12-ketahanan-kanal-whatsapp.md) diimplementasikan
- [ ] Feature flag runtime (mis. `AGENT_ROUTER_PERCENT`) tanpa redeploy, kalau ternyata sering diubah

## 10. Saran pelengkap di luar admin app

Hal yang lebih murah dipasang daripada dibangun, dan menutup celah yang tidak sebaiknya ditangani admin app:

| Kebutuhan | Saran | Kenapa bukan di admin app |
|-----------|-------|---------------------------|
| Uptime dari luar VPS | **Uptime Kuma** di luar VPS, atau layanan gratis seperti Better Stack/UptimeRobot yang memeriksa `satsy.id` dan `api.satsy.id/health/ready` | Kalau VPS mati, admin app dan alert-nya ikut mati. Pemeriksa uptime harus berjalan di tempat lain |
| Error aplikasi dengan stack trace | **Sentry** (tier gratis) di API, worker, web, dan admin, dengan `beforeSend` yang membuang body request dan isi pesan | Pengelompokan error, jejak rilis, dan notifikasi sudah jadi. Membangunnya sendiri memakan waktu berminggu-minggu |
| Membaca log kontainer | **Dozzle** (±20 MB), hanya lewat Tailscale | Cukup ringan untuk VPS 8 GB dan tidak perlu menyimpan log di database |
| Kueri lambat | Aktifkan `pg_stat_statements` di image Postgres | Dibutuhkan layar Sistem, dan satu baris konfigurasi |
| Grafik infrastruktur jangka panjang | Tunda. Kalau dibutuhkan: Netdata (satu kontainer) | Heartbeat dan layar Sistem sudah cukup untuk beta |

Satu aturan untuk semuanya: **log tidak boleh memuat isi pesan** ([06 §8](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/06-privasi-keamanan-pdp.md#8-kontrol-akses-internal)). Sebelum Sentry atau Dozzle dipasang, pastikan `AGENT_TOOL_LOG_PAYLOAD` mati dan tidak ada log yang mencetak `content`.

## 11. Pertanyaan terbuka

1. **Lapisan jaringan mana yang dipilih?** Tailscale, Cloudflare Access, IP allowlist, atau TOTP ([§3.5](#35-celah-yang-perlu-ditutup-api-key-saja-belum-memenuhi-06-8)). Tanpa salah satunya, login API key saja belum memenuhi 06 §8.
2. **Apakah email pengguna boleh tampil utuh** di daftar pengguna, atau disamarkan (`mu***@gmail.com`) dan baru ditampilkan utuh di halaman detail yang tercatat `admin_read`?
3. **Definisi "pengguna aktif"**: cukup ≥ 1 pesan masuk, atau harus ada tindakan (capture atau tindak lanjut pengingat) sesuai kandidat metrik bintang utara di [01 §10](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/01-spesifikasi-produk.md#10-metrik-keberhasilan)? Definisi ini menentukan isi rollup, jadi perlu diputuskan sebelum Fase 3.
4. **Dependensi `recharts` dan `@tanstack/react-table`** disetujui atau tidak ([§7.1](#71-stack))?
5. **Anggaran biaya AI harian** untuk alert: berapa USD per hari?
6. **Broadcast ke semua pengguna** (misalnya pengumuman gangguan) sengaja tidak dimasukkan. Pesan massal lewat WhatsApp berisiko memicu pemblokiran nomor ([F12](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/features/F12-ketahanan-kanal-whatsapp.md)). Kalau tetap dibutuhkan, sebaiknya lewat email atau Telegram saja, dengan pacing.
