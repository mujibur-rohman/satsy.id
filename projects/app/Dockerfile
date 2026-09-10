# syntax=docker/dockerfile:1

# Butuh `output: "standalone"` di next.config.ts — tanpa itu stage runtime di
# bawah tidak menemukan .next/standalone dan build gagal di COPY.

# ---- dependensi --------------------------------------------------------------
FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci

# ---- build -------------------------------------------------------------------
FROM node:24-alpine AS build
WORKDIR /app

# NEXT_PUBLIC_* dipanggang ke bundle klien saat build, tidak dibaca saat start.
# Konsekuensinya image ini terikat ke satu environment; nilai produksinya
# datang sebagai --build-arg dari GitHub Actions.
ARG NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL}
ENV NEXT_TELEMETRY_DISABLED=1

COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

# ---- image akhir -------------------------------------------------------------
FROM node:24-alpine AS runtime
RUN apk add --no-cache tini curl
WORKDIR /app

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0

COPY --from=build --chown=node:node /app/public ./public
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static

USER node
EXPOSE 3000

ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "server.js"]
