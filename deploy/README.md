# Operasi produksi Satsy

Konfigurasi migrasi 15 Oktober 2026: VPS `43.173.52.170`, Ubuntu 24.04,
2 vCPU, RAM 4 GB, swap 2 GB, disk 60 GB. Semua data dimulai baru.
Rencana kapasitas VPS lama di `docs/08-deployment.md` merupakan catatan historis.

## Layanan dan akses

- `https://satsy.id`: web Next.js.
- `https://api.satsy.id/api/v1/health/live`: kesehatan API NestJS.
- `https://waha.satsy.id/dashboard/`: dashboard WhatsApp; login dan API key ada
  di `vps.md` lokal yang diabaikan Git, dan di `/opt/satsy/env/waha.env` pada VPS.
- PostgreSQL, Redis, gateway, scheduler, agent-worker, dan ingest-worker hanya
  dapat diakses dari jaringan Docker. Hanya SSH, HTTP, HTTPS terbuka di host.
- WhatsApp harus dipasangkan melalui QR pada sesi `default` setelah pemasangan baru.

Akses operator: `ssh -i ~/.ssh/satsy_new_vps ubuntu@43.173.52.170`.
Kunci CI terpisah dari kunci operator. Secrets `VPS_HOST`, `VPS_USER`,
`VPS_SSH_KEY`, `VPS_KNOWN_HOSTS` pada repo menunjuk VPS baru.

## Environment

`/opt/satsy/env/{api,web,postgres,waha}.env` memiliki mode 600, direktori mode
700. Nilai provider eksternal berasal dari environment produksi lokal;
kredensial database, sesi, enkripsi, admin, dan WAHA dibuat ulang untuk instalasi
baru. `VISIT_INGEST_KEY` sama pada web dan API; API key dan kunci HMAC WAHA sama
pada API dan WAHA. Rahasia aplikasi tidak dikirim ke CI atau ke image build.

Tripay belum dikonfigurasi bila tiga kredensialnya kosong. Login Google tetap
memakai callback `https://api.satsy.id/api/v1/auth/google/callback`, sehingga
pergantian IP tidak memerlukan perubahan callback. Pengujian login interaktif
memerlukan pengguna masuk melalui browser.

## Deployment dan rollback

Push ke `main` memicu `.github/workflows/deploy.yml`: lint/test/typecheck,
build dua image dengan tag commit SHA, pemindaian Trivy, kemudian deployment.
Pemindaian melaporkan HIGH/CRITICAL tanpa memblokir pemulihan layanan.
Image infrastruktur dipin ke digest. Jangan mengganti digest tanpa pengujian.

Image API/web juga diuji di jaringan staging internal dengan database baru,
tanpa akses provider eksternal atau port publik. Patch basic-auth WAHA
mempertahankan realm agar prompt login browser berfungsi.

Deployment memakai lock, mengambil backup sebelum migrasi pada deployment
berikutnya, menjalankan migrasi satu kali, memeriksa worker dan healthcheck,
serta menguji HTTPS untuk ketiga domain. Token registry dibatasi pada direktori
Docker sementara yang dibuang setelah deployment.

```sh
cd /opt/satsy
docker compose ps
docker compose logs --tail 100 api gateway waha
# Manual deploy/rollback: gunakan SHA commit penuh yang pernah dibangun CI.
# Image privat membutuhkan docker login ghcr.io dengan token packages:read.
bash deploy.sh <full-commit-sha>
```

Rollback aplikasi otomatis memakai image container sebelumnya ketika kesehatan
gagal. Skema database tidak di-revert otomatis. Periksa kompatibilitas migrasi
sebelum rollback manual; pulihkan backup jika migrasi tidak kompatibel.
Kegagalan HTTPS membuat pipeline gagal dan membiarkan container aktif agar
masalah DNS/TLS bisa diperiksa tanpa mengganti kode yang sudah sehat.

## Backup dan pemulihan

Cron pukul **02.00 WIB** menjalankan `backup.sh`. Backup mencakup seluruh cluster
PostgreSQL (termasuk database sesi WAHA), environment, Compose, dan Caddyfile.
Arsip dienkripsi AES-256 dengan PBKDF2 lalu diunggah ke bucket S3 aplikasi,
prefix `satsy-backups/`; ukuran objek diverifikasi setelah upload. Salinan lokal
tersimpan tujuh hari. Salinan cloud belum memiliki penghapusan otomatis.
Media sementara WAHA dan antrean Redis tidak masuk arsip ini; lampiran aplikasi
berada di bucket S3. Sesi WAHA menggunakan penyimpanan PostgreSQL.

Kunci pemulihan di `/opt/satsy/env/backup.key` dan salinan di laptop
`~/.config/satsy/backup.key`; kunci sengaja tidak dimasukkan ke arsip terenkripsi.
Simpan salinan laptop ini dengan aman agar VPS yang hilang tetap bisa dipulihkan.

```sh
bash /opt/satsy/backup.sh
tail /var/log/satsy-backup.log
# Unduh arsip dari S3 lalu dekripsi pada mesin pemulihan:
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 \
  -pass file:backup.key -in recovery-YYYYMMDD-HHMMSS.tar.gz.enc \
  | tar xz -C /direktori-pemulihan
```

Uji restore pada cluster PostgreSQL kosong dan terisolasi. Jangan menyalurkan
`postgres-all.sql.gz` ke produksi aktif: dump memuat perintah penggantian database.

## Verifikasi migrasi 15 Oktober 2026

Deployment commit `8738d6648d8ee80661f6d3fc4ca9d727b4102ef9` berhasil melalui
[GitHub Actions](https://github.com/mujibur-rohman/satsy.id/actions/runs/38751140412).
934 unit test API, lint/typecheck web, dua build image, dua scan Trivy, serta
staging dan deployment selesai. Kesepuluh container berjalan; API/web/WAHA,
PostgreSQL, Redis, dan gateway lolos healthcheck yang tersedia. Web dan API
readiness menjawab HTTPS 200; dashboard WAHA menolak tanpa login (401) dan
menjawab 200 dengan kredensial yang benar. CORS API menerima `https://satsy.id`.

Kredensial S3, Telegram, dan akses model AI diperiksa langsung. CORS bucket
menambahkan `https://satsy.id` dan mempertahankan origin lokal yang sudah ada.
Kredensial Tripay kosong pada environment sumber, sehingga pembayaran belum
aktif. Login Google interaktif belum diuji. WAHA menunggu QR pada sesi `default`.

Backup `recovery-20261015-213453.tar.gz.enc` berhasil diunggah, diunduh kembali,
didekripsi, dan dipulihkan pada cluster PostgreSQL terisolasi. Hasil restore
memuat 50 migrasi serta database `waha_noweb` dan `waha_noweb_default`.
Untuk mengulang uji restore pada masa mendatang:

```sh
scp deploy/verify-backup.sh ubuntu@43.173.52.170:~/verify-satsy-backup.sh
ssh ubuntu@43.173.52.170 'bash ~/verify-satsy-backup.sh'
```

Script hanya membuat dan menghapus container database pengujian dengan nama
`satsy-restore-check-<timestamp>`, tanpa port
publik. Database produksi tidak ditimpa oleh pengujian.
