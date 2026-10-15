#!/usr/bin/env bash
set -euo pipefail
umask 077
cd /opt/satsy
WORK=$(mktemp -d /opt/satsy/backups/.verify-XXXXXX)
NAME="satsy-restore-check-$(date +%s)"
cleanup() { docker rm -fv "$NAME" >/dev/null 2>&1 || true; rm -rf "$WORK"; }
trap cleanup EXIT
FILE=$(find /opt/satsy/backups -maxdepth 1 -name 'recovery-*.tar.gz.enc' -printf '%f\n' | sort | tail -1)
[[ -n "$FILE" ]]
docker compose run --rm --no-deps -T -v "$WORK:/recovery" -e BACKUP_FILE="$FILE" api node --input-type=module <<'JS'
import {S3Client, GetObjectCommand} from '@aws-sdk/client-s3';
import {createWriteStream} from 'node:fs';
import {pipeline} from 'node:stream/promises';
const client=new S3Client({region:process.env.S3_REGION,endpoint:process.env.S3_ENDPOINT||undefined,forcePathStyle:process.env.S3_FORCE_PATH_STYLE==='true',credentials:{accessKeyId:process.env.S3_ACCESS_KEY_ID,secretAccessKey:process.env.S3_SECRET_ACCESS_KEY}});
const result=await client.send(new GetObjectCommand({Bucket:process.env.S3_BUCKET,Key:`satsy-backups/${process.env.BACKUP_FILE}`}));
await pipeline(result.Body,createWriteStream('/recovery/download.enc',{mode:0o600}));
console.log('Encrypted backup downloaded from offsite storage');
JS
cmp "/opt/satsy/backups/$FILE" "$WORK/download.enc"
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass file:env/backup.key -in "$WORK/download.enc" | tar xz -C "$WORK"
[[ ! -f "$WORK/env/backup.key" ]]
PG_IMAGE=$(docker inspect satsy-postgres --format '{{.Config.Image}}')
docker run -d --name "$NAME" --network none --memory 256m \
  -e POSTGRES_USER=restore_admin -e POSTGRES_PASSWORD="$(openssl rand -hex 24)" "$PG_IMAGE" >/dev/null
ready=false
for attempt in {1..30}; do
  if docker exec "$NAME" pg_isready -U restore_admin -d template1 >/dev/null 2>&1; then ready=true; break; fi
  sleep 2
done
$ready || exit 1
if ! gzip -dc "$WORK/postgres-all.sql.gz" | docker exec -i "$NAME" psql -U restore_admin -d restore_admin -v ON_ERROR_STOP=1 > "$WORK/restore.log" 2>&1; then
  tail -n 12 "$WORK/restore.log"
  exit 1
fi
EXPECTED=$(docker exec satsy-postgres psql -U satsy -d satsy -tAc 'SELECT count(*) FROM migrations')
ACTUAL=$(docker exec "$NAME" psql -U restore_admin -d satsy -tAc 'SELECT count(*) FROM migrations')
[[ "$EXPECTED" == "$ACTUAL" ]]
echo "Restore verified: $ACTUAL migrations, full cluster restored in isolated PostgreSQL"
docker exec "$NAME" psql -U restore_admin -d satsy -tAc "SELECT datname FROM pg_database WHERE datname LIKE 'waha%' ORDER BY datname"
