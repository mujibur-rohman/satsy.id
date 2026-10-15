#!/usr/bin/env bash
# Daily encrypted recovery archive: all PostgreSQL databases (including WAHA)
# and production configuration. The recovery key must also be kept off-host.
set -euo pipefail
umask 077
cd /opt/satsy
DIR=/opt/satsy/backups
STAMP="$(date +%Y%m%d-%H%M%S)"
mkdir -p "$DIR"
chmod 700 "$DIR"
exec 8>"$DIR/.backup.lock"
flock -n 8 || { echo "Backup lain masih berjalan"; exit 1; }
WORK="$(mktemp -d "$DIR/.work-XXXXXX")"
trap 'rm -rf "$WORK"' EXIT
# Dump the whole cluster: WAHA creates databases in addition to satsy.
docker exec satsy-postgres pg_dumpall -U satsy --clean --if-exists | gzip -6 > "$WORK/postgres-all.sql.gz"
gzip -t "$WORK/postgres-all.sql.gz"
[[ $(stat -c%s "$WORK/postgres-all.sql.gz") -gt 1024 ]]
cp -a env "$WORK/env"
cp docker-compose.yml Caddyfile .env "$WORK/"
# The backup encryption key is intentionally not inside its own archive.
rm -f "$WORK/env/backup.key"
FILE="recovery-$STAMP.tar.gz.enc"
tar -czf - -C "$WORK" . | openssl enc -aes-256-cbc -salt -pbkdf2 -iter 200000 \
  -pass file:/opt/satsy/env/backup.key -out "$DIR/$FILE"
# Upload with the existing application S3 client and credentials. No credentials
# are copied into CI, shell arguments, or build contexts.
docker compose run --rm --no-deps -T \
  -v "$DIR:/backups:ro" -e BACKUP_FILE="$FILE" api \
  node --input-type=module < /opt/satsy/backup-upload.mjs
find "$DIR" -name 'recovery-*.tar.gz.enc' -mtime +7 -delete
echo "[$(date -Is)] Backup complete: $FILE"
