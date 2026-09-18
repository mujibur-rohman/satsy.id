# syntax=docker/dockerfile:1

# Satu image untuk kelima entrypoint (main, gateway, scheduler, agent-worker,
# ingest-worker). Yang membedakan hanya `command` di compose — bukan lima image
# yang bisa saling berbeda versi saat deploy berhenti di tengah jalan.
#
# Dibangun di CI, tidak pernah di VPS: lihat docs/08-deployment.md bagian 1.

# ---- dependensi lengkap, untuk build ----------------------------------------
FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci

# ---- kompilasi TypeScript ----------------------------------------------------
FROM node:24-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

# ---- dependensi runtime saja -------------------------------------------------
# Lapisan terpisah supaya devDependencies tidak pernah menyentuh image akhir.
# `typeorm` ada di dependencies, jadi CLI migrasi tetap ikut ke sini.
FROM node:24-alpine AS prod-deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev

# ---- image akhir -------------------------------------------------------------
FROM node:24-alpine AS runtime

# tini menjadi PID 1 supaya SIGTERM sampai ke Node dan `enableShutdownHooks`
# sempat menutup koneksi BullMQ. curl dipakai healthcheck compose — lebih murah
# daripada menyalakan proses Node kedua tiap 30 detik di tiap kontainer.
RUN apk add --no-cache \
    tini curl poppler-utils tesseract-ocr tesseract-ocr-data-eng \
    tesseract-ocr-data-ind ocrmypdf

WORKDIR /app
ENV NODE_ENV=production

COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --chown=node:node package.json ./

USER node

ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "dist/main"]
