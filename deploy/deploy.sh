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

TAG="${1:?pemakaian: deploy.sh <image-tag>}"
COMPOSE="docker compose -f docker-compose.yml"

# Tag yang sedang jalan, untuk rollback. Dibaca sebelum .env ditimpa.
PREV_TAG="$(grep -E '^IMAGE_TAG=' .env 2>/dev/null | cut -d= -f2- || true)"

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
$COMPOSE pull --quiet postgres redis caddy waha api web

log "Menyalakan data layer"
$COMPOSE up -d postgres redis
wait_healthy satsy-postgres || rollback
wait_healthy satsy-redis    || rollback

log "Menjalankan migrasi"
# --no-deps: postgres sudah hidup di atas, tidak perlu compose menilai ulang.
# Kontainer sekali pakai, memakai image BARU terhadap skema LAMA.
if ! $COMPOSE run --rm --no-deps api npm run db:migrate:prod; then
  rollback
fi

log "Menukar proses aplikasi"
$COMPOSE up -d --remove-orphans

# Caddyfile di-mount sebagai berkas tunggal, dan rsync menggantinya lewat
# rename — kontainer tetap memegang inode lama, jadi `caddy reload` pun membaca
# isi lama. Hanya restart yang memasang ulang berkasnya. Dilakukan hanya bila
# isinya berubah supaya deploy biasa tidak memutus koneksi HTTPS.
if [[ "$(sha256sum Caddyfile | cut -d' ' -f1)" != \
      "$(docker exec satsy-caddy sha256sum /etc/caddy/Caddyfile 2>/dev/null | cut -d' ' -f1)" ]]; then
  log "Caddyfile berubah — restart caddy"
  $COMPOSE restart caddy
fi

log "Memeriksa kesehatan"
ok=true
for c in satsy-api satsy-web satsy-gateway satsy-waha satsy-caddy; do
  wait_healthy "$c" || ok=false
done
$ok || rollback

# Caddy tidak punya healthcheck, jadi "running" saja tidak membuktikan apa-apa:
# proses yang gagal mengambil sertifikat tetap terlihat hidup. Yang benar-benar
# ingin diketahui adalah apakah ketiga nama menjawab lewat HTTPS.
log "Uji asap lewat HTTPS"
smoke_ok=true
for url in https://satsy.id https://api.satsy.id/api/v1/health/live; do
  # curl yang gagal tetap mencetak 000 lewat -w, jadi cukup telan kode keluarnya.
  code="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 20 "$url" 2>/dev/null)" || true
  printf '    %-50s %s\n' "$url" "$code"
  [[ "$code" =~ ^(200|204)$ ]] || smoke_ok=false
done
if ! $smoke_ok; then
  # Tidak memicu rollback: pada deploy pertama Let's Encrypt bisa perlu satu-dua
  # menit, dan mengembalikan kode karena sertifikat belum terbit salah sasaran.
  log "PERINGATAN — uji asap belum lolos. Kontainer sehat, tapi periksa Caddy:"
  echo "    docker compose logs --tail 50 caddy"
fi

log "Membersihkan image lama"
docker image prune -af --filter 'until=168h' >/dev/null 2>&1 || true

log "Selesai — $TAG aktif"
$COMPOSE ps
