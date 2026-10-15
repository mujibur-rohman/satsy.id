#!/usr/bin/env bash
# Boot the new API/web images against an empty, isolated staging database.
# The internal-only network prevents provider calls or delivery of real messages.
set -euo pipefail
cd /opt/satsy
TAG="${1:?commit SHA required}"
[[ "$TAG" =~ ^[a-f0-9]{40}$ ]] || exit 1
PREFIX="satsy-preflight-${TAG:0:12}"
API_IMAGE="ghcr.io/mujibur-rohman/satsy-api:$TAG"
WEB_IMAGE="ghcr.io/mujibur-rohman/satsy-web:$TAG"
PG_IMAGE="$(docker compose config --format json | python3 -c 'import json,sys; print(json.load(sys.stdin)["services"]["postgres"]["image"])')"
REDIS_IMAGE="$(docker compose config --format json | python3 -c 'import json,sys; print(json.load(sys.stdin)["services"]["redis"]["image"])')"
cleanup() {
  docker rm -fv "$PREFIX-api" "$PREFIX-web" "$PREFIX-postgres" "$PREFIX-redis" >/dev/null 2>&1 || true
  docker network rm "$PREFIX" >/dev/null 2>&1 || true
}
trap cleanup EXIT
cleanup
docker network create --internal "$PREFIX" >/dev/null
docker run -d --name "$PREFIX-postgres" --network "$PREFIX" --network-alias postgres \
  --memory 256m --env-file env/postgres.env "$PG_IMAGE" >/dev/null
docker run -d --name "$PREFIX-redis" --network "$PREFIX" --network-alias redis \
  --memory 64m "$REDIS_IMAGE" >/dev/null
ready=false
for attempt in {1..30}; do
  if docker exec "$PREFIX-postgres" pg_isready -U satsy -d satsy >/dev/null 2>&1; then ready=true; break; fi
  sleep 2
done
$ready || { echo 'Staging PostgreSQL failed'; exit 1; }
docker run --rm --network "$PREFIX" --memory 384m --env-file env/api.env \
  -e NODE_OPTIONS=--max-old-space-size=192 "$API_IMAGE" npm run db:migrate:prod
docker run -d --name "$PREFIX-api" --network "$PREFIX" --network-alias api \
  --memory 384m --env-file env/api.env -e NODE_OPTIONS=--max-old-space-size=192 "$API_IMAGE" >/dev/null
docker run -d --name "$PREFIX-web" --network "$PREFIX" \
  --memory 384m --env-file env/web.env -e NODE_OPTIONS=--max-old-space-size=256 "$WEB_IMAGE" >/dev/null
for target in api web; do
  if [[ "$target" == api ]]; then url=http://localhost:3100/api/v1/health/ready; else url=http://localhost:3000/; fi
  ready=false
  for attempt in {1..30}; do
    if docker exec "$PREFIX-$target" curl -fsS -o /dev/null "$url"; then ready=true; break; fi
    sleep 2
  done
  if ! $ready; then docker logs --tail 40 "$PREFIX-$target"; exit 1; fi
  echo "Staging $target: healthy"
done
