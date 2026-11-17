#!/usr/bin/env bash
#
# Dijalankan DI VPS oleh GitHub Actions: bash /opt/satsy/deploy.sh <image-tag>
#
# Urutannya disengaja — pull, migrasi, baru tukar proses. Kalau migrasi gagal,
# aplikasi lama masih berjalan di atas skema lama dan tidak ada yang rusak.
# Menjalankan migrasi dari entrypoint kontainer akan membuat kelima proses Nest
# berlomba menjalankan migrasi yang sama saat start.

set -euo pipefail

cd /opt/satsy

# Serialize manual deployments with CI deployments too.
exec 9>/opt/satsy/.deploy.lock
flock -n 9 || { echo "Deployment lain masih berjalan"; exit 1; }

TAG="${1:?pemakaian: deploy.sh <image-tag>}"
[[ "$TAG" =~ ^[a-f0-9]{40}$ ]] || { echo "Gunakan full commit SHA sebagai image tag"; exit 1; }
COMPOSE="docker compose -f docker-compose.yml"

# Tag yang sedang jalan, untuk rollback. Dibaca sebelum .env ditimpa.
PREV_IMAGE="$(docker inspect --format '{{.Config.Image}}' satsy-api 2>/dev/null || true)"
PREV_TAG="${PREV_IMAGE##*:}"
[[ "$PREV_TAG" =~ ^[a-f0-9]{40}$ ]] || PREV_TAG=''

log() { printf '\n\033[1m==> %s\033[0m\n' "$*"; }

# Menunggu container melaporkan sehat. Yang tanpa healthcheck (scheduler,
# agent-worker, ingest-worker) tidak diperiksa di sini: mereka tidak membuka
# port, dan `restart: unless-stopped` yang menangani proses yang mati.
wait_healthy() {
  local name="$1" deadline=$((SECONDS + 120)) status
  while ((SECONDS < deadline)); do
    status="$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$name" 2>/dev/null || echo missing)"
    case "$status" in
      healthy|running) echo "    $name: $status"; return 0 ;;
      unhealthy)       echo "    $name: unhealthy"; return 1 ;;
    esac
    sleep 3
  done
  echo "    $name: timeout setelah 120 detik (status terakhir: ${status:-tidak diketahui})"
  return 1
}

rollback() {
  if [[ -z "$PREV_TAG" ]]; then
    log "GAGAL — tidak ada tag sebelumnya untuk rollback. Kontainer dibiarkan apa adanya supaya bisa diperiksa."
    exit 1
  fi
  log "GAGAL — rollback ke $PREV_TAG"
  set_tag "$PREV_TAG"
  $COMPOSE up -d --remove-orphans || true
  # Migrasi tidak di-revert otomatis. Migrasi yang menghapus kolom akan
  # mematahkan kode lama, dan menebak mana yang aman untuk dibalik tanpa
  # melihat isinya lebih berbahaya daripada berhenti dan memanggil orang.
  log "Kode kembali ke $PREV_TAG. Skema database TIDAK dikembalikan — periksa manual."
  exit 1
}

set_tag() {
  if grep -qE '^IMAGE_TAG=' .env 2>/dev/null; then
    sed -i "s|^IMAGE_TAG=.*|IMAGE_TAG=$1|" .env
  else
    printf 'IMAGE_TAG=%s\n' "$1" >> .env
  fi
}

log "Deploy $TAG (sebelumnya: ${PREV_TAG:-belum ada})"
set_tag "$TAG"

log "Menarik image"
if ! $COMPOSE pull --quiet postgres redis waha api web; then
  [[ -z "$PREV_TAG" ]] || set_tag "$PREV_TAG"
  exit 1
fi

log "Menguji image di staging terisolasi"
if ! bash /opt/satsy/preflight.sh "$TAG"; then
  [[ -z "$PREV_TAG" ]] || set_tag "$PREV_TAG"
  exit 1
fi

log "Menyalakan data layer"
$COMPOSE up -d postgres redis
wait_healthy satsy-postgres || rollback
wait_healthy satsy-redis    || rollback

if [[ -n "$PREV_TAG" ]] && docker inspect satsy-api >/dev/null 2>&1; then
  log "Backup sebelum migrasi"
  bash /opt/satsy/backup.sh
fi

log "Menjalankan migrasi"
# --no-deps: postgres sudah hidup di atas, tidak perlu compose menilai ulang.
# Kontainer sekali pakai, memakai image BARU terhadap skema LAMA.
if ! $COMPOSE run --rm --no-deps api npm run db:migrate:prod; then
  rollback
fi

log "Menukar proses aplikasi"
if ! $COMPOSE up -d --remove-orphans; then
  rollback
fi

# Add only this site's fragment to the existing host reverse proxy.
# Keep a copy so a failed validation/reload can restore the previous fragment.
CADDY_SITE=/etc/caddy/sites-enabled/satsy.caddy
CADDY_PREVIOUS=$(mktemp)
had_caddy_site=false
if sudo test -f "$CADDY_SITE"; then
  sudo cat "$CADDY_SITE" > "$CADDY_PREVIOUS"
  had_caddy_site=true
fi
sudo install -m 644 Caddyfile "$CADDY_SITE"
if ! sudo caddy validate --config /etc/caddy/Caddyfile || ! sudo systemctl reload caddy; then
  if $had_caddy_site; then sudo install -m 644 "$CADDY_PREVIOUS" "$CADDY_SITE"; else sudo rm -f "$CADDY_SITE"; fi
  rm -f "$CADDY_PREVIOUS"
  sudo systemctl reload caddy || true
  rollback
fi
rm -f "$CADDY_PREVIOUS"

log "Memeriksa kesehatan"
ok=true
for c in satsy-api satsy-web satsy-gateway satsy-waha satsy-scheduler satsy-agent-worker satsy-ingest-worker; do
  wait_healthy "$c" || ok=false
done
$ok || rollback
# Background workers must remain alive after their initialization too.
sleep 10
for c in satsy-scheduler satsy-agent-worker satsy-ingest-worker; do
  state="$(docker inspect --format '{{.State.Status}} {{.RestartCount}}' "$c")"
  [[ "$state" == "running 0" ]] || { echo "$c: $state"; rollback; }
done

# Caddy tidak punya healthcheck, jadi "running" saja tidak membuktikan apa-apa:
# proses yang gagal mengambil sertifikat tetap terlihat hidup. Yang benar-benar
# ingin diketahui adalah apakah ketiga nama menjawab lewat HTTPS.
log "Uji asap lewat HTTPS"
smoke_ok=false
for attempt in {1..12}; do
  smoke_ok=true
  for url in https://satsy.id https://api.satsy.id/api/v1/health/live https://waha.satsy.id/; do
    code="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 10 "$url" 2>/dev/null)" || true
    printf '    %-50s %s\n' "$url" "$code"
    case "$url:$code" in
      https://waha.satsy.id/:401|https://satsy.id:200|https://api.satsy.id/api/v1/health/live:200) ;;
      *) smoke_ok=false ;;
    esac
  done
  $smoke_ok && break
  sleep 10
done
if ! $smoke_ok; then
  log "GAGAL — kontainer aktif, tetapi HTTPS belum lolos. Periksa DNS dan log Caddy."
  exit 1
fi

# This is a shared Docker host. Keep older images for rollback and never run
# a global image prune that could remove another application's artifacts.

log "Selesai — $TAG aktif"
$COMPOSE ps
