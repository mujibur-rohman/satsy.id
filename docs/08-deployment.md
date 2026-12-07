# Deployment & CI/CD

> **Migrasi 15 Oktober 2026:** VPS aktif berpindah ke `43.173.52.170` (4 GB RAM).
> Panduan operasional saat ini ada di [deploy/README.md](../deploy/README.md).
> Detail VPS lama di bawah disimpan sebagai catatan perencanaan historis.

Versi 0.3 · 2026-09-15 · **status: berkas siap dan teruji di laptop; VPS belum disentuh**

Dokumen ini merencanakan pemasangan satsy ke satu VPS beserta pipeline yang mengirimnya ke sana. [02](02-arsitektur-teknis.md#6-deployment) menjelaskan bentuk sistemnya; dokumen ini menjelaskan cara ia sampai ke mesin dan tetap hidup di sana.

Satu penyimpangan dari [02](02-arsitektur-teknis.md#4-pilihan-stack) yang perlu dicatat di depan: tabel stack di sana menempatkan Next.js di Vercel. Beta ini menaruhnya di VPS yang sama supaya hanya ada satu pipeline dan satu tempat membaca log. Kalau trafik landing page tumbuh, memindahkannya ke Vercel adalah perubahan DNS plus satu variabel — bukan perombakan.

## 1. Batasan yang membentuk rencana

Tiga hal menentukan hampir semua keputusan di bawah.

**Satu VPS, sekarang 8 GB.** `43.157.211.213` — Ubuntu 24.04.4 LTS, **8 GB RAM**. Rencana awal ditulis untuk mesin 2 vCPU, 1.9 GB RAM, swap 1.9 GB, disk 40 GB; RAM sudah dinaikkan, tetapi jumlah vCPU, swap, dan disk setelah upgrade belum dicek ulang — periksa dengan `nproc`, `free -h`, dan `df -h` lalu perbarui baris ini.

**Build tetap tidak terjadi di VPS.** Di mesin 1.9 GB alasannya memori: `next build` sendirian meminta sekitar 1.5 GB dan akan memicu OOM killer. Di 8 GB build itu muat, tetapi alasannya tidak hilang, hanya berganti. Build memakan CPU yang sama dengan agent dan scheduler selama beberapa menit, image yang dibangun di CI bisa ditarik ulang persis untuk rollback, dan VPS tidak perlu memegang toolchain maupun kredensial build. CI yang membangun image, VPS hanya menarik dan menjalankan.

**Satu kode, sembilan proses.** `projects/api` punya lima entrypoint terpisah (`main`, `gateway`, `scheduler`, `agent-worker`, `ingest-worker`) yang sengaja dipisah di [02](02-arsitektur-teknis.md#6-deployment). Ditambah `web`, `waha`, `postgres`, `redis`, itu sembilan kontainer. PDF tools berjalan di proses pemanggil: `api` untuk dashboard dan `agent-worker` untuk chat.

## 2. Domain dan DNS

Domain: **satsy.id** (sebelumnya `satsy.alunika.id`; nama lama kini hanya dialihkan permanen ke nama baru oleh Caddy). Ketiga record di bawah ditambahkan di pengelola DNS zona `satsy.id`, bukan di panel VPS.

| Tipe | Nama | Nilai | Dipakai untuk |
|------|------|-------|---------------|
| A | `satsy.id` | `43.157.211.213` | Landing + dashboard (Next.js) |
| A | `api.satsy.id` | `43.157.211.213` | REST API + callback OAuth |
| A | `waha.satsy.id` | `43.157.211.213` | Dashboard & Swagger WAHA (basic-auth) |

Record ini harus sudah menyebar **sebelum** Caddy pertama kali dijalankan. Let's Encrypt memverifikasi lewat HTTP-01 ke domain tersebut; kalau DNS belum siap, Caddy akan kena rate limit setelah beberapa percobaan gagal dan kita menunggu satu jam tanpa alasan.

Gateway tidak mendapat subdomain. Ia mendengarkan `POST /webhooks/waha` di port 3101 dan WAHA memanggilnya lewat jaringan Docker internal (`http://gateway:3101/webhooks/waha`). Endpoint yang membawa isi pesan pengguna tidak punya alasan untuk bisa dijangkau dari internet.

## 3. Topologi di VPS

```
Internet :80 :443
      │
   Caddy  (auto-TLS, satu-satunya yang publish port)
      ├── satsy.id       → web:3000
      ├── api.satsy.id   → api:3100
      └── waha.satsy.id  → waha:3000

  jaringan docker "satsy" (tidak ada port ke host):
      postgres:5432 ── redis:6379
      api · gateway:3101 · scheduler · agent-worker · ingest-worker
      web · waha:3000
```

Perbedaan penting dari `docker-compose.yml` di root repo: di produksi **tidak ada satu pun `ports:`** kecuali milik Caddy. Compose lokal memetakan Postgres ke 5433 dan Redis ke 6380 supaya bisa disentuh dari mesin developer. Di VPS pemetaan itu berarti Postgres terbuka ke internet, karena aturan yang ditulis Docker masuk ke `DOCKER-USER` dan melewati UFW. Akses ke database dari laptop dilakukan lewat SSH tunnel, bukan lewat port yang dibuka.

WAHA di beta ini satu kontainer dengan satu sesi, memakai volume untuk state. Pemisahan ke `waha-1`/`waha-2` dan penyimpanan sesi ke PostgreSQL yang dijelaskan [F12](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/features/F12-ketahanan-kanal-whatsapp.md) menunggu WAHA Plus — struktur compose di bawah menyiapkan tempatnya, tapi tidak menjalankannya sekarang.

## 4. Anggaran memori

Angka di bawah adalah perkiraan awal untuk menentukan batas, bukan hasil pengukuran. [02](02-arsitektur-teknis.md#6-deployment) benar bahwa konsumsi WAHA harus diukur sendiri di beta. `mem_limit` dipasang supaya satu proses yang bocor tidak menyeret yang lain.

> **Status:** `deploy/docker-compose.prod.yml` masih memakai batas lama yang disetel untuk mesin 1.9 GB (kolom "Batas di compose"). Kolom "Batas usulan 8 GB" belum diterapkan. Sampai compose diubah, mesin 8 GB berjalan dengan plafon lama — aman, tetapi setiap proses dibatasi jauh di bawah yang sebenarnya tersedia.

| Kontainer | Perkiraan | Batas di compose (1.9 GB) | Batas usulan 8 GB |
|-----------|-----------|---------------------------|-------------------|
| postgres (pgvector) | ~700 MB dengan tuning usulan | 320 MB | 1.5 GB |
| redis (appendonly) | ~50 MB | 96 MB | 256 MB |
| waha (NOWEB) | ~300 MB | 448 MB | 1 GB |
| web (Next.js standalone) | ~150 MB | 256 MB | 512 MB |
| api | ~200 MB | 256 MB | 512 MB |
| gateway | ~150 MB | 224 MB | 384 MB |
| scheduler | ~150 MB | 224 MB | 384 MB |
| agent-worker | ~200 MB | 256 MB | 512 MB |
| ingest-worker | ~200 MB | 224 MB | 512 MB |
| caddy | ~20 MB | 64 MB | 128 MB |
| OS + dockerd | ~300 MB | — | — |
| **Total** | **~2.4 GB normal; api/agent-worker naik saat OCR/render** | | **5.6 GB + OS** |

Di mesin 1.9 GB jumlah seluruh `mem_limit` (2.37 GB) melebihi RAM fisik, jadi plafon hanya menjawab "satu proses bocor, siapa yang dibunuh", bukan "apakah semuanya muat bersamaan". Dengan batas usulan, jumlah plafon ditambah OS (~7.4 GB) masih di bawah 8 GB. Artinya, kalau semua kontainer menyentuh plafonnya bersamaan pun, kernel tidak perlu memilih korban di luar kontainer yang bocor. Sisa RAM di atas perkiraan normal (~5 GB) tidak terbuang: Linux memakainya sebagai page cache, yang langsung mempercepat PostgreSQL.

Penyesuaian yang ikut berubah:

- **Heap Node** (`NODE_OPTIONS=--max-old-space-size`) disetel sekitar 70% dari `mem_limit` masing-masing: 256 untuk plafon 384 MB, 384 untuk plafon 512 MB. Nilai 160 yang sekarang dipasang ke semua proses Nest dan web berasal dari mesin lama. PDF01–08 memakai heap proses, sementara Poppler/Tesseract/OCRmyPDF berjalan sebagai proses anak.
- **Tuning Postgres:** `shared_buffers=512MB`, `effective_cache_size=2GB`, `work_mem=8MB`, `maintenance_work_mem=256MB`.
- **`max_connections` perlu dihitung ulang.** Kode belum menyetel ukuran pool TypeORM, sehingga lima proses Nest dapat memakai sampai 50 koneksi, sedangkan compose memasang `max_connections=40`. Usulan: `max_connections=100`, atau setel pool per proses secara eksplisit.
- **`vm.swappiness=10` tetap.** Dengan 8 GB, swap seharusnya jarang tersentuh. Alasannya tetap sama: proses aktif yang ter-swap berarti pengingat telat, dan pengingat telat 10 menit adalah cacat produk ([02](02-arsitektur-teknis.md#1-batasan-yang-membentuk-arsitektur)).
- **`docker system prune` mingguan tetap.** Image API membawa Poppler, Tesseract, dan OCRmyPDF sehingga image lama menumpuk lebih cepat.

Setelah stack hidup di 8 GB, ukur konsumsi sebenarnya dengan `docker stats` selama beberapa hari, termasuk saat ada job OCR, lalu ganti kolom perkiraan dengan angka ukur.

## 5. Perubahan kode yang diperlukan lebih dulu

Tiga hal di repo belum siap untuk kontainer. Ini prasyarat, bukan bagian opsional.

**`projects/app/next.config.ts` belum punya `output: 'standalone'`.** Tanpa itu, image produksi harus memuat seluruh `node_modules` (ratusan MB) alih-alih bundle mandiri ~40 MB. Perubahannya satu baris.

**`NEXT_PUBLIC_API_URL` dipanggang saat build, bukan dibaca saat start.** Konsekuensinya nilai produksi (`https://api.satsy.id/api/v1`) harus masuk sebagai build arg di GitHub Actions, dan image `web` menjadi terikat ke satu environment. Ini bawaan Next.js, bukan sesuatu yang bisa dihindari tanpa memindahkan URL ke endpoint konfigurasi runtime.

**Migrasi perlu perintah sendiri, tapi tidak perlu `tsx`.** `npm run db:migrate` menunjuk ke `src/database/data-source.ts` lewat `tsx` — file TypeScript, yang tidak ada di image produksi. Dugaan awal saya, image akhir karenanya harus memuat `tsx` dan `src/`; ternyata tidak. `dist/database/data-source.js` ikut ter-compile, dan `data-source-options.ts` meng-import daftar migrasi secara statis dari `migrations/index.js` alih-alih memakai glob path, jadi versi kompilasinya lengkap dan bisa dipakai apa adanya. Diuji langsung: CLI TypeORM memuat berkas itu sampai tuntas dan berhenti hanya di koneksi database.

Yang ditambahkan cukup satu skrip, `db:migrate:prod`, menunjuk ke `dist/`:

```
node ./node_modules/typeorm/cli.js migration:run -d dist/database/data-source.js
```

`typeorm` ada di `dependencies`, bukan `devDependencies`, jadi CLI-nya ikut ke image runtime tanpa tambahan apa pun. Satu catatan untuk yang menjalankannya: `data-source.js` memanggil `configuration()`, yang menjalankan validasi zod atas **seluruh** env — jadi perintah migrasi menuntut env produksi lengkap, bukan hanya `DATABASE_URL`.

## 6. Artefak yang akan dibuat

| Berkas | Isi |
|--------|-----|
| `projects/api/Dockerfile` | Multi-stage `node:24-alpine`, termasuk binary PDF/OCR. Satu image untuk kelima entrypoint; yang membedakan hanya `command` di compose |
| `projects/app/Dockerfile` | Multi-stage, output standalone, `NEXT_PUBLIC_API_URL` sebagai `ARG` |
| `deploy/docker-compose.prod.yml` | Sepuluh servis, `mem_limit`, healthcheck, `depends_on: condition: service_healthy` |
| `deploy/Caddyfile` | Tiga site block, TLS otomatis, header keamanan, batas ukuran body |
| `deploy/deploy.sh` | Dijalankan di VPS: pull → migrasi → tukar proses → periksa → rollback kalau gagal |
| `deploy/backup.sh` | `pg_dump` harian + rotasi 7 hari + volume sesi WAHA mingguan |
| `deploy/env-example/*.env` | Empat berkas env produksi tanpa nilai, sebagai daftar periksa |
| `.github/workflows/checks.yml` | Lint + test, reusable — dipanggil CI maupun deploy |
| `.github/workflows/ci.yml` | Memanggil checks untuk setiap PR dan branch selain `main` |
| `.github/workflows/deploy.yml` | checks → build → push GHCR → SSH deploy, hanya dari `main` |
| `deploy/vps-bootstrap.sh` | Menyiapkan VPS kosong: paket, UFW, Docker, rotasi log, cron backup |

Tuning PostgreSQL ditulis sebagai flag `command:` di compose, bukan sebagai `postgres.conf` yang di-mount seperti rencana awal. Sebuah conf file menggantikan **seluruh** berkas bawaan image, jadi satu setelan yang lupa disalin menjadi perubahan diam-diam yang baru ketahuan saat ada yang lambat.

`docker-compose.yml` di root tetap seperti sekarang — ia milik pengembangan lokal dan tidak boleh dipakai ulang untuk produksi. Dua berkas terpisah lebih jujur daripada satu berkas dengan enam `profiles` yang harus dibaca dua kali sebelum tahu apa yang jalan.

## 7. Pipeline CI/CD

Registry: **GHCR** (`ghcr.io/mujibur-rohman/satsy-api`, `satsy-web`), privat. Gratis untuk repo privat dan otentikasinya memakai token yang sama dengan repo, jadi tidak menambah vendor.

### 7.1 `ci.yml` — setiap push dan PR

```
lint-api      → npm ci && npm run lint
test-api      → npm ci && npm run test
typecheck-web → npm ci && npm run typecheck
lint-web      → npm ci && npm run lint
```

Berjalan paralel, dengan cache `npm` per `package-lock.json`. `test:e2e` tidak masuk sini: ia butuh Postgres dan Redis hidup, jadi ia menyusul sebagai job terpisah dengan `services:` setelah pipeline dasar terbukti stabil.

### 7.2 `deploy.yml` — hanya `main`, dan hanya kalau `ci` hijau

```
1. build-api    docker/build-push-action → ghcr.io/…/satsy-api:${{ sha }} + :latest
2. build-web    idem, dengan --build-arg NEXT_PUBLIC_API_URL=https://api.satsy.id/api/v1
   (1 dan 2 paralel, cache layer via GitHub Actions cache)

3. deploy       rsync deploy/ ke /opt/satsy, lalu bash deploy.sh <sha>:
   a. docker compose pull
   b. docker compose up -d postgres redis   (tunggu sehat)
   c. docker compose run --rm --no-deps api npm run db:migrate:prod
   d. docker compose up -d --remove-orphans
   e. tunggu healthcheck api, web, gateway, waha, caddy (timeout 120 detik)
   f. gagal → kembalikan IMAGE_TAG ke tag sebelumnya dan up -d, keluar error
```

Urutan a→b→c disengaja. Migrasi dijalankan **setelah** image baru ada di mesin tapi **sebelum** proses lama diganti, dari kontainer sekali pakai. Kalau migrasi gagal, aplikasi lama masih berjalan di atas skema lama dan tidak ada yang rusak. Menjalankan migrasi di dalam entrypoint kontainer akan membuat kelima proses Nest berlomba menjalankan migrasi yang sama saat start — TypeORM mengunci, tapi empat proses akan menunggu lalu gagal boot karena timeout.

Rollback mengembalikan kode, **bukan skema**. Migrasi tidak di-revert otomatis: migrasi yang menghapus kolom akan mematahkan kode lama, dan menebak mana yang aman dibalik tanpa melihat isinya lebih berbahaya daripada berhenti dan memanggil orang. `deploy.sh` menyatakan ini di keluarannya saat rollback terjadi.

Downtime saat `up -d` adalah beberapa detik: kontainer lama berhenti, yang baru start. Rolling update tanpa jeda butuh dua set kontainer hidup bersamaan. Di 1.9 GB itu tidak muat. Di 8 GB memorinya cukup, tetapi `docker compose up -d` tidak melakukan rolling update sendiri, sehingga butuh tambahan seperti dua salinan `api`/`web` di belakang Caddy. Gateway dan scheduler tetap harus tunggal, jadi keduanya tetap mengalami jeda. Untuk beta, jeda beberapa detik dapat diterima; yang tidak dapat diterima adalah kehilangan pesan masuk selama jeda itu — WAHA akan mencoba ulang webhook yang gagal, dan `jobId` di `waha.adapter.ts` sudah berupa hash deterministik sehingga percobaan ulang tidak menghasilkan pengingat ganda.

### 7.3 Rahasia

| Tempat | Isi |
|--------|-----|
| GitHub Secrets | `VPS_SSH_KEY` (kunci deploy, khusus untuk ini), `VPS_HOST`, `VPS_USER`, `VPS_KNOWN_HOSTS` |
| GitHub otomatis | `GITHUB_TOKEN` untuk push ke GHCR — tidak perlu dibuat |
| VPS `/opt/satsy/env/*.env` | Semua rahasia aplikasi. `chmod 600`, pemilik `ubuntu` |

`VPS_KNOWN_HOSTS` diisi keluaran `ssh-keyscan -t ed25519 43.157.211.213`, dijalankan sekali lalu disimpan. Alternatifnya adalah memindai host key setiap deploy, yang berarti mempercayai apa pun yang kebetulan menjawab di alamat itu.

Satu batas yang perlu diketahui sebelum menemukannya saat panik: `GITHUB_TOKEN` yang dipakai VPS untuk `docker login ghcr.io` hanya berlaku selama job deploy berjalan. Itu justru yang diinginkan — kredensial registry tidak menganggur di mesin. Konsekuensinya, `docker compose pull` yang dijalankan manual di VPS di lain waktu akan ditolak. Image yang sudah ditarik tetap ada di disk, jadi restart dan reboot tidak terpengaruh; yang tidak bisa hanya menarik image baru tanpa menjalankan pipeline. Kalau itu ternyata dibutuhkan, jalannya adalah PAT `read:packages` terpisah yang disimpan di VPS — bukan memperpanjang umur token deploy.

Rahasia aplikasi (`OPENAI_API_KEY`, `SESSION_SECRET`, `TRIPAY_PRIVATE_KEY`, `GOOGLE_CALENDAR_TOKEN_KEY`, `TELEGRAM_BOT_TOKEN`, `WAHA_HOOK_HMAC_KEY`) **tidak** lewat GitHub. Ia hanya ada di VPS. Alasannya: rahasia yang melewati CI muncul di log build kalau ada satu perintah yang tidak hati-hati, dan daftar orang yang bisa membaca GitHub Secrets tumbuh seiring tim tumbuh sementara daftar orang yang bisa SSH tidak.

Nilai yang berubah untuk produksi, dari `projects/api/.env.example`:

```
NODE_ENV=production
SWAGGER_ENABLED=false
CORS_ORIGINS=https://satsy.id
DATABASE_URL=postgres://satsy:<baru>@postgres:5432/satsy
REDIS_URL=redis://redis:6379
SESSION_COOKIE_DOMAIN=.satsy.id
WEB_APP_URL=https://satsy.id
GOOGLE_CALLBACK_URL=https://api.satsy.id/api/v1/auth/google/callback
GOOGLE_CALENDAR_CALLBACK_URL=https://api.satsy.id/api/v1/calendar/google/callback
GOOGLE_CALENDAR_WEBHOOK_URL=https://api.satsy.id/api/v1/calendar/google/webhook
WAHA_URL=http://waha:3000
```

`SESSION_COOKIE_DOMAIN` harus `.satsy.id` karena dashboard dan API duduk di subdomain berbeda — persis kasus yang disebut komentar di `.env.example`. Dan `WAHA_HOOK_URL` di `projects/waha/.env` menjadi `http://gateway:3101/webhooks/waha`.

Unggahan File di web memakai S3 multipart upload langsung dari browser ke bucket dalam bagian 16 MiB. Pengguna dapat menjeda lalu melanjutkan dari bagian terakhir, menambah unggahan saat yang lain berjalan, dan membatalkan sesi. Tidak ada batas 50 MB per file pada alur ini, tetapi kuota penyimpanan paket tetap berlaku. Aturan produksi ada di `deploy/s3-upload-cors.json` dan `deploy/s3-upload-lifecycle.json`; aturan R2 lokal ada di `deploy/r2-upload-cors.json` dan `deploy/r2-upload-lifecycle.json`. Tanpa CORS, PUT bagian dari browser diblokir. Lifecycle membatalkan sesi multipart yang ditinggalkan setelah dua hari di S3 atau tujuh hari di R2. API memverifikasi ukuran dan jenis objek yang selesai sebelum mencatatnya sebagai attachment. Untuk AWS S3, jalankan `aws s3api put-bucket-cors --bucket "$S3_BUCKET" --cors-configuration file://deploy/s3-upload-cors.json` dan `aws s3api put-bucket-lifecycle-configuration --bucket "$S3_BUCKET" --lifecycle-configuration file://deploy/s3-upload-lifecycle.json` dari mesin dengan izin bucket. Perintah ini mengganti konfigurasi bucket yang ada; gabungkan aturan lama bila konfigurasi berubah. Pastikan kredensial API memiliki izin multipart S3 (`s3:PutObject`, `s3:ListMultipartUploadParts`, dan `s3:AbortMultipartUpload`). Verifikasi dengan mengunggah file lebih dari 50 MB lewat `/file`, jeda lalu lanjutkan, dan pastikan file muncul dan dapat diunduh. Rollback: pulihkan konfigurasi CORS/lifecycle bucket sebelumnya, lalu kembalikan versi API dan web sebelumnya.

`API_PREFIX` tetap **`api`**, bukan `api/v1`, meski seluruh URL publik berbentuk `/api/v1/...`. `configure-app.ts` memanggil `enableVersioning({ type: VersioningType.URI, defaultVersion: '1' })`, yang menyisipkan segmen `v1` sendiri. Saya sempat menuliskannya `api/v1` dan menjalankan containernya: hasilnya `/api/v1/v1/health/live`, dengan `/api/v1/health/live` menjawab 404. Yang ikut patah bukan cuma healthcheck, tapi juga kedua callback Google, `NEXT_PUBLIC_API_URL`, dan uji asap di `deploy.sh` — semuanya menunjuk ke jalur yang tidak ada.

Tujuh variabel di atas wajib terisi di produksi, ditegakkan `superRefine` di `env.validation.ts`: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL`, `TELEGRAM_BOT_USERNAME`, `TELEGRAM_BOT_TOKEN`, `OPENAI_API_KEY`, `S3_BUCKET`. Yang mengejutkan: **perintah migrasi ikut menuntut ketujuhnya**, karena `data-source.js` memanggil `configuration()` yang menjalankan validasi penuh. Jadi `.env` yang belum lengkap tidak menghasilkan API yang setengah jalan — ia menghentikan deploy di langkah migrasi, sebelum proses apa pun ditukar.

Dua callback Google di atas harus didaftarkan sebagai authorised redirect URI di Google Cloud Console sebelum login pertama dicoba, kalau tidak alurnya gagal dengan `redirect_uri_mismatch` yang tidak menjelaskan apa-apa.

## 8. Persiapan VPS

Dijalankan sekali, sebelum deploy pertama.

**Keamanan akses lebih dulu.** VPS ini sekarang menerima login password, dan passwordnya tersimpan sebagai teks biasa di `vps.md`. Berkas itu memang sudah masuk `.gitignore` (baris 53), jadi ia tidak pernah ikut ter-commit — tapi login password dari mana saja tetap berarti port 22 yang terbuka ke internet hanya dijaga satu string. Langkahnya: pasang kunci publik, uji login dengan kunci di sesi terpisah **sebelum** menutup yang lain, lalu `PasswordAuthentication no` di `sshd_config`, lalu buat kunci deploy terpisah untuk GitHub Actions. Kunci deploy dipisah supaya bisa dicabut tanpa mengunci diri sendiri.

**Sisanya dikerjakan `deploy/vps-bootstrap.sh`**, sekali jalan dan aman diulang:

1. `apt upgrade` + `unattended-upgrades` untuk patch keamanan
2. Zona waktu `Asia/Jakarta`, supaya cron backup dan stempel log terbaca sejalan dengan `TZ` yang sudah dipasang kontainer
3. UFW: `deny incoming`, izinkan 22, 80, 443
4. Docker Engine + compose plugin dari repo resmi Docker, `usermod -aG docker ubuntu`
5. `/etc/docker/daemon.json`: `log-driver: local`, `max-size 10m`, `max-file 3`
6. `vm.swappiness=10`
7. `/opt/satsy/{env,backups}`, `env/` dengan mode 700
8. Cron backup harian 02:00

Satu hal yang **tidak** dilakukan skrip itu: mematikan login password. Mematikannya dari dalam skrip berarti satu kesalahan kecil mengunci satu-satunya jalan masuk. Skrip mencetak langkahnya di akhir, untuk dikerjakan manual setelah login dengan kunci terbukti jalan di terminal kedua yang masih terbuka.

Soal UFW ada satu salah paham yang perlu ditulis supaya tidak terulang: **UFW tidak menjaga port yang dipetakan Docker.** Docker menulis aturannya sendiri ke rantai `DOCKER-USER` yang dievaluasi lebih dulu, jadi `ports: - '5433:5432'` tetap terbuka ke internet meski UFW bilang `deny incoming`. Itulah alasan sebenarnya `docker-compose.prod.yml` tidak memetakan satu pun port selain milik Caddy — bukan karena UFW dianggap cukup.

**Yang tidak dilakukan:** fail2ban. Setelah login password dimatikan, ia menjaga sesuatu yang sudah tidak bisa ditembus. Menambah daemon yang tidak menjaga apa-apa hanya menambah hal yang perlu dirawat.

## 9. Backup

`pg_dump` harian ke `/opt/satsy/backups`, `gzip`, simpan 7 hari terakhir. Volume sesi WAHA (`satsy-waha-sessions`) diarsipkan mingguan — kehilangan volume itu berarti memindai ulang QR untuk setiap nomor, yang di produksi berarti WhatsApp mati sampai ada orang memegang telepon.

Yang masih kurang dan harus diakui: backup yang hidup di disk yang sama dengan databasenya bukan backup, itu salinan. Ia menyelamatkan dari `DROP TABLE` yang salah, bukan dari VPS yang hilang. Langkah berikutnya adalah menyalin dump ke S3 — akun AWS sudah ada ([02](02-arsitektur-teknis.md#4-pilihan-stack)), jadi ini hanya soal satu bucket dan satu baris di skrip backup. Sebelum ada pengguna beta sungguhan, salinan lokal cukup; sesudahnya, tidak.

**Restore harus diuji sekali sebelum beta dibuka.** Backup yang tidak pernah dipulihkan adalah backup yang statusnya tidak diketahui.

## 10. Observability

[02 bagian 7](02-arsitektur-teknis.md#7-observability) menetapkan metrik yang wajib ada. Yang bisa dipasang di lapisan deployment tanpa menambah beban berarti:

- Healthcheck compose di tiap servis, `restart: unless-stopped`. `api` sudah punya `@nestjs/terminus` dan rute `/api/v1/health/live`
- Log ke `local` driver dengan rotasi, dibaca lewat `docker compose logs`
- Uptime check eksternal (UptimeRobot gratis) ke `https://api.satsy.id/api/v1/health/live` — pemantauan yang berjalan di mesin yang sama tidak akan memberi tahu saat mesin itu mati

Sentry dan dashboard metrik belum masuk rencana ini. Keduanya butuh keputusan terpisah tentang biaya dan retensi data — dan [06](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/06-privasi-keamanan-pdp.md) berlaku untuk isi pesan yang mungkin ikut terkirim ke pihak ketiga di dalam stack trace.

## 11. Urutan eksekusi

Empat tahap. Setiap tahap menghasilkan sesuatu yang bisa diperiksa, jadi kalau ada yang salah kita tahu tahap mana.

| Tahap | Isi | Selesai kalau |
|-------|-----|---------------|
| 1 | Tiga A record di sumopod | ✅ ketiganya menjawab `43.157.211.213` |
| 2 | Perubahan kode bagian 5 + semua berkas bagian 6 | ✅ selesai — lihat bagian 13 |
| 3 | `vps-bootstrap.sh`, kunci SSH, keempat berkas env | Login dengan kunci berhasil, password mati, `docker run hello-world` jalan |
| 4 | Deploy manual pertama, lalu aktifkan `deploy.yml` | Ketiga domain HTTPS hijau, migrasi jalan, login Google berhasil |

Deploy pertama sengaja manual. Kalau pipeline yang pertama kali menjalankannya, kegagalan apa pun harus didiagnosis lewat log GitHub Actions dengan satu lapisan tambahan di antaranya.

## 12. Yang belum diputuskan

| Hal | Kenapa ditunda |
|-----|----------------|
| Menerapkan batas memori 8 GB ke compose | RAM sudah 8 GB; `mem_limit`, heap Node, tuning Postgres, dan `max_connections` di bagian 4 belum dipindahkan ke `docker-compose.prod.yml` |
| WAHA Plus + sesi di PostgreSQL | Butuh lisensi berbayar; [F12](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/features/F12-ketahanan-kanal-whatsapp.md) menjelaskan kapan ia jadi wajib |
| Dump backup ke S3 | Bagian 9. Wajib sebelum ada pengguna beta sungguhan |
| Sentry | Bagian 10. Perlu keputusan retensi data lebih dulu |
| Staging environment | Di 8 GB memorinya muat, tetapi staging di mesin yang sama berbagi CPU, disk, dan kernel dengan produksi. Uji beban di staging bisa melambatkan pengingat sungguhan. Pilihan yang lebih bersih adalah VPS kecil terpisah |
| `test:e2e` di CI | Menyusul setelah pipeline dasar stabil |

## 13. Apa yang sudah diuji, dan apa yang belum

Berkas rencana yang tidak pernah dijalankan hanyalah tebakan yang rapi. Yang di bawah ini benar-benar dieksekusi di laptop, bukan dibaca ulang.

| Diuji | Cara | Hasil |
|-------|------|-------|
| Kedua Dockerfile | `docker build` sungguhan | API 480 MB, web 298 MB |
| Alpine + musl | `npm ci --omit=dev` di `node:24-alpine` | Lolos — tidak perlu pindah ke `-slim` |
| Isi image API | `ls` di dalam container | Kelima entrypoint + `typeorm/cli.js` ada; `tsx`, `vitest`, `oxlint`, `prettier`, `@nestjs/cli` tidak ikut |
| Migrasi produksi | Image asli → pgvector:pg16 sungguhan | 26 migrasi sampai `COMMIT`, 16 tabel, ekstensi `vector` + `pgcrypto` aktif |
| Boot API | `NODE_ENV=production`, Postgres + Redis hidup | Semua route termap, berjalan sebagai `uid=1000(node)` |
| Route callback Google | Dicocokkan dengan `RouterExplorer` di log | Ketiganya cocok |
| Boot web | Container standalone | `Ready`, `GET /` → 200, `uid=1000(node)` |
| `NEXT_PUBLIC_API_URL` terpanggang | `grep` di `.next/static/chunks` | `https://api.satsy.id/api/v1`, tanpa sisa `localhost:3100` |
| `docker-compose.prod.yml` | `docker compose config` | 10 servis resolve, anchor ter-merge, `mem_limit` terpasang |
| Ketiga workflow + compose | Parser YAML | Valid |
| 49 variabel env produksi | `diff` terhadap `.env.example` | Identik |

Satu bug tertangkap justru karena menjalankannya: `API_PREFIX` sempat saya isi `api/v1`, yang menghasilkan `/api/v1/v1/...` dan membuat setiap URL — healthcheck, kedua callback Google, `NEXT_PUBLIC_API_URL`, uji asap — menunjuk ke 404. Ditemukan dalam hitungan menit di laptop; kalau lolos, ia akan muncul sebagai "login Google error terus" saat deploy pertama.

**Yang belum diuji, dan tidak bisa diuji dari sini:**

| Belum diuji | Kenapa |
|-------------|--------|
| Image arsitektur amd64 | Laptop ini arm64. Yang terbukti adalah logika Dockerfile-nya, bukan image amd64-nya. GitHub Actions yang membangun itu, di runner amd64 |
| Caddy + Let's Encrypt | Perlu port 80 publik di domain sungguhan. Baru terbukti saat deploy pertama |
| WAHA | Perlu pemindaian QR nomor sungguhan |
| `deploy.sh` utuh | Perlu VPS yang sudah disiapkan. Sintaksnya bersih, alurnya belum pernah berjalan |
| Anggaran memori bagian 4 | Semuanya perkiraan, termasuk batas usulan 8 GB. Angka sebenarnya baru ada setelah stack hidup — ukur, lalu perbarui tabelnya |
| Spesifikasi VPS setelah upgrade | Hanya RAM 8 GB yang diketahui; vCPU, swap, dan disk perlu dicek ulang di mesinnya |
