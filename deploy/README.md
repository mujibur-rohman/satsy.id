# Operasi produksi Satsy

Target migrasi 17 November 2026: `ubuntu@43.156.31.205`, Ubuntu 24.04,
2 vCPU, RAM 4 GB. Host berbagi dengan Alunika, BengkelOS, dan BimbleOS.
Database Satsy dan sesi WhatsApp dibuat baru; data VPS lama tidak dipulihkan.

## Arsitektur

Caddy **host** yang sudah ada menangani TLS. Fragment `deploy/Caddyfile`
dipasang ke `/etc/caddy/sites-enabled/satsy.caddy`, divalidasi, lalu di-reload.
Konfigurasi aplikasi lain tetap dipertahankan. Jangan menjalankan Caddy Docker
atau bootstrap VPS kosong versi lama pada host ini.

Sembilan container Satsy: PostgreSQL/pgvector, Redis, API, gateway, scheduler,
agent-worker, ingest-worker, web, WAHA. Port hanya di loopback host:

| Domain | Upstream host |
| --- | --- |
| satsy.id | 127.0.0.1:13000 |
| api.satsy.id | 127.0.0.1:13100 |
| waha.satsy.id | 127.0.0.1:13200 |

PostgreSQL, Redis, gateway, dan worker tidak membuka port host.
Volume persisten dan rotasi log dikonfigurasi di Compose. Tambahan swap 2 GiB
`/swapfile-satsy` memberikan total sekitar 4 GiB swap pada host bersama ini.
Jangan menjalankan `docker system prune` atau prune image global pada host ini.

## Environment dan akses

Sumber provider: `projects/api/.env.production`; web:
`projects/app/.env.production`. Nilai runtime dipasang di
`/opt/satsy/env/{api,web,postgres,waha}.env`, mode 600, direktori 700.
`/opt/satsy/.env` berisi tag image dan digest WAHA, tanpa kredensial provider.
Jangan commit environment, private key, atau `vps.md`.

Database URL, Redis URL, dan WAHA URL memakai nama service Docker.
Password database, session secret, kunci enkripsi kalender, admin, pencatatan
kunjungan, serta kredensial WAHA dibuat baru. Kunci kunjungan web/API dan
API key/HMAC API/WAHA harus sama. Provider eksternal dipertahankan dari env sumber.

```sh
ssh -i ~/.ssh/satsy_vps_202611 ubuntu@43.156.31.205
cd /opt/satsy
docker compose ps
docker compose logs --tail 100 api gateway waha
sudo journalctl -u caddy -n 50
```

## Bootstrap dan CI/CD

1. Jalankan `deploy/vps-bootstrap.sh` sebagai deployment user dengan sudo.
   Script memeriksa Docker dan Caddy yang sudah ada, membuat direktori, serta
   memasang timer backup tanpa mengubah zona waktu atau me-restart Docker.
2. Pasang env production dan `/opt/satsy/env/backup.key`; simpan salinan kunci
   pemulihan di laptop `~/.config/satsy/backup-202611.key`.
3. Arahkan A record `satsy.id`, `api.satsy.id`, `waha.satsy.id` ke IP target;
   pastikan tidak ada AAAA yang masih menuju host lama.
4. Secrets GitHub `VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY`, `VPS_KNOWN_HOSTS`
   menunjuk host baru. Kunci operator dan CI terpisah.
5. Push `main` atau jalankan workflow Deploy. Pipeline lint/test/typecheck,
   build/push image bertag full commit SHA, scan Trivy, lalu deployment.
6. Setelah backup dan restore berhasil: `sudo systemctl start satsy-backup.timer`.

Deployment memakai lock. Image baru diuji dengan database staging kosong di
jaringan internal tanpa akses provider. Migrasi dijalankan sekali sebelum
aplikasi baru dinyalakan. Healthcheck, kestabilan worker, dan HTTPS ketiga domain
diperiksa. Kegagalan DNS/TLS membuat pipeline gagal dengan container tetap aktif.
Scan HIGH/CRITICAL dilaporkan tetapi belum memblokir deployment pemulihan.

```sh
# Manual deploy/rollback, image harus sudah dibangun dan tersedia di registry.
bash /opt/satsy/deploy.sh <full-commit-sha>
```

Rollback otomatis menggunakan image sebelumnya bila startup aplikasi gagal.
Skema database tidak di-revert otomatis; periksa kompatibilitas migrasi sebelum
rollback. Fragment Caddy sebelumnya dipulihkan jika validasi/reload gagal.

## Backup dan pemulihan

Timer `satsy-backup.timer` berjalan pukul **02.00 WIB**. Backup mencakup seluruh
cluster PostgreSQL (termasuk sesi WAHA), env, Compose, dan fragment Caddy.
Arsip dienkripsi AES-256/PBKDF2 dan diunggah ke bucket S3/R2 aplikasi pada prefix
`satsy-backups/`; ukuran hasil upload diverifikasi. Salinan lokal disimpan tujuh
hari. Kunci dekripsi tidak dimasukkan ke arsipnya sendiri.

```sh
bash /opt/satsy/backup.sh
bash /opt/satsy/verify-backup.sh
sudo systemctl list-timers satsy-backup.timer
sudo journalctl -u satsy-backup.service
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 \
  -pass file:backup-202611.key -in recovery-YYYYMMDD-HHMMSS.tar.gz.enc \
  | tar xz -C /direktori-pemulihan
```

Uji restore memakai cluster terisolasi. Jangan restore dump ke database aktif:
dump memuat perintah penggantian database. Redis dan media sementara WAHA tidak
masuk arsip; lampiran aplikasi disimpan di bucket S3/R2.

## Verifikasi pengguna

Login Google perlu diuji interaktif. Pada database baru semua pengguna masuk
sebagai akun baru. WhatsApp perlu dipasangkan ulang lewat QR sesi `default`
di `https://waha.satsy.id/dashboard/`; kredensial ada di env WAHA di VPS.
Uji transaksi pembayaran memerlukan transaksi nyata/sandbox yang sesuai env.
