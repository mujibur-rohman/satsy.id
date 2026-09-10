#!/usr/bin/env bash
#
# Cron harian: 0 2 * * *  /opt/satsy/backup.sh  >> /var/log/satsy-backup.log 2>&1
#
# Peringatan yang harus tetap terbaca: backup yang hidup di disk yang sama
# dengan databasenya bukan backup, itu salinan. Ia menyelamatkan dari DROP
# TABLE yang salah, bukan dari VPS yang hilang. Menyalin ke S3 adalah langkah
# berikutnya — akun AWS sudah ada. Lihat docs/08-deployment.md bagian 9.

set -euo pipefail

DIR=/opt/satsy/backups
KEEP_DAYS=7
STAMP="$(date +%Y%m%d-%H%M%S)"
DOW="$(date +%u)"   # 7 = Minggu

mkdir -p "$DIR"

# ---- PostgreSQL --------------------------------------------------------------
# --clean --if-exists supaya berkasnya bisa dipulihkan ke database yang sudah
# terisi tanpa membuatnya ulang lebih dulu.
docker exec satsy-postgres pg_dump -U satsy -d satsy --clean --if-exists \
  | gzip -6 > "$DIR/postgres-$STAMP.sql.gz"

# gzip pada pipe menyembunyikan kegagalan pg_dump di balik status keluar 0,
# jadi hasilnya diperiksa: dump yang gagal biasanya berakhir sangat kecil.
size=$(stat -c%s "$DIR/postgres-$STAMP.sql.gz")
if (( size < 1024 )); then
  echo "[$(date -Is)] GAGAL: dump hanya $size byte, kemungkinan pg_dump error"
  rm -f "$DIR/postgres-$STAMP.sql.gz"
  exit 1
fi
echo "[$(date -Is)] postgres-$STAMP.sql.gz ($size byte)"

# ---- sesi WAHA, mingguan -----------------------------------------------------
# Kehilangan volume ini berarti memindai ulang QR untuk setiap nomor — di
# produksi itu artinya WhatsApp mati sampai ada orang memegang telepon.
if [[ "$DOW" == "7" ]]; then
  docker run --rm \
    -v satsy_satsy-waha-sessions:/sessions:ro \
    -v "$DIR":/backup \
    alpine:3 tar czf "/backup/waha-sessions-$STAMP.tar.gz" -C /sessions .
  echo "[$(date -Is)] waha-sessions-$STAMP.tar.gz"
fi

# ---- rotasi ------------------------------------------------------------------
find "$DIR" -name 'postgres-*.sql.gz'       -mtime "+$KEEP_DAYS" -delete
find "$DIR" -name 'waha-sessions-*.tar.gz'  -mtime +28           -delete

df -h /opt/satsy | tail -1
