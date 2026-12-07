# Dokumentasi satsy.id

Asisten AI personal lewat Telegram & WhatsApp. Bukan tempat menyimpan — tapi seseorang yang mengingatkan.

Terakhir diperbarui: 2026-09-15

> **Dokumen produk pindah ke [satsy-hub](https://github.com/mujibur-rohman/satsy-hub)** (2026-12-07):
> spesifikasi fitur F01–F15, 00 riset, 01 spesifikasi produk, 05 unit economics, 06 privasi,
> 07 beta readiness, `changes/` dan `superpowers/specs/`. Di sana juga ada story dan register
> keputusan. Di repo ini tinggal dokumen teknis yang berubah bersama kode: 02, 03, 04, 08, 09,
> 10, `ai-connectors` dan `qa/`. Clone hub di samping repo ini (`../satsy-hub`).

## Dokumen inti

| # | Dokumen | Isi |
|---|---------|-----|
| 00 | [Riset Pasar & Kompetitor](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/00-riset-pasar-dan-kompetitor.md) | Memoris, Dola, Martin, pemain lokal, temuan ekonomi WhatsApp, data retensi |
| 01 | [Spesifikasi Produk](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/01-spesifikasi-produk.md) | Visi, positioning, persona, prinsip produk, roadmap fase, metrik |
| 02 | [Arsitektur Teknis](02-arsitektur-teknis.md) | Komponen, alur data, stack, deployment |
| 03 | [Model Data](03-model-data.md) | Skema database lengkap |
| 04 | [Desain AI & Agent](04-desain-ai-agent.md) | Routing model, tool, memori, prompt, guardrail |
| 05 | [Unit Economics](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/05-unit-economics.md) | Biaya per user, harga, margin, batas wajar pakai |
| 06 | [Privasi, Keamanan & UU PDP](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/06-privasi-keamanan-pdp.md) | Enkripsi, retensi, hak subjek data, kepatuhan |
| 07 | [Telegram Beta Readiness](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/07-beta-readiness-telegram.md) | QA menyeluruh: cara menjalankan uji otomatis dan manual, respons yang diharapkan, edge case, recovery, keamanan, exit criteria beta, dan status kasus terakhir |
| 08 | [Deployment & CI/CD](08-deployment.md) | VPS satsy.id: topologi kontainer, anggaran memori, pipeline GitHub Actions → GHCR → VPS, rahasia, backup, urutan eksekusi, dan catatan apa yang sudah teruji |
| 09 | [Email Transaksional](09-email.md) | Fitur yang punya email beserta trigger-nya, dan saran email yang perlu ditambahkan |
| 10 | [Admin App](10-admin-app.md) | Aplikasi internal untuk monitoring dan operasional: login API key dari env, peta fitur per layar, prasyarat data, endpoint `/admin/*`, alert, deployment, dan fase pengerjaan. Rancangan, belum ada kode |

## Spesifikasi per fitur

| ID | Fitur | Fase | Spec |
|----|-------|------|------|
| F01 | Onboarding & Penautan Kanal | 1 | [F01](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/features/F01-onboarding-dan-kanal.md) · alur Telegram jalan ujung ke ujung, WhatsApp belum |
| F02 | Smart Capture | 1 | [F02](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/features/F02-smart-capture.md) · teks, voice note, foto, PDF, dan link jalan ujung ke ujung, termasuk penggabungan pesan beruntun |
| F03 | Pengingat | 1 | [F03](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/features/F03-pengingat.md) · penjadwal jalan, parsing waktu belum |
| F04 | Tugas | 1 | [F04](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/features/F04-tugas.md) · CRUD & bahasa alami jalan, deteksi mandek belum |
| F05 | Kalender & Acara | 2 | [F05](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/features/F05-kalender-acara.md) |
| F06 | Memori & Pencarian | 1 | [F06](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/features/F06-memori-dan-pencarian.md) · pencarian hybrid dan potongan dokumen jalan; pemangkasan memori belum |
| F07 | Manajemen File | 2 | [F07](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/features/F07-manajemen-file.md) · penyimpanan, pencarian, dan pengiriman file asli |
| F09 | Persona & Preferensi | 2 | [F09](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/features/F09-persona-dan-preferensi.md) · agent, copy backend, dan dashboard bilingual Indonesia–English |
| F10 | Dashboard Web | 2 | [F10](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/features/F10-dashboard-web.md) · halaman dashboard berjalan dan mengikuti locale akun, termasuk File, Pengaturan, dan Data & Privasi |
| F11 | Langganan & Pembayaran | 1 | [F11](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/features/F11-langganan-dan-pembayaran.md) · tiga tingkat: Gratis, Pro Rp29.000, Max Rp49.000 |
| F12 | Kanal WhatsApp (WAHA) & Ketahanannya | 1 | [F12](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/features/F12-ketahanan-kanal-whatsapp.md) |
| F13 | Grup & Paket Bareng | 2 | [F13](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/features/F13-grup-dan-paket-bareng.md) · **ditunda** — kemampuan grup pindah ke paket Max ([F11](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/features/F11-langganan-dan-pembayaran.md#2-paket)); rancangan privasi grupnya tetap dipakai |
| F13a | Grup untuk Max | 2 | [F13a](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/features/F13a-grup-max.md) · **implementasi awal Telegram dan WhatsApp di kode, belum dirilis** — anggota non-Max boleh memakai grup milik pelanggan Max |
| F14 | PDF Tools lewat Chat | 2–3 | [F14](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/features/F14-pdf-tools.md) · kode PDF01–PDF12 disimpan untuk versi 2; API, tool chat, dan UI sementara dinonaktifkan |
| F15 | Keuangan Personal / Ledger Ringan | 3 | [Desain F15](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/superpowers/specs/2026-09-17-keuangan-personal-design.md) · [Implementasi v2](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/superpowers/specs/2026-09-17-keuangan-v2-implementation.md): transaksi, review, laporan, ekspor, budget mingguan/bulanan dengan reset otomatis, dan tool chat; tagihan dan otomatisasi lanjutan belum diimplementasikan |

## Kode

| Path | Isi |
|------|-----|
| [`projects/api`](../projects/api) | REST API NestJS 12 + OpenAPI, plus empat proses dari basis kode yang sama: gateway kanal, agent, ingest, dan scheduler. Isinya lapisan database TypeORM (`users`, `user_preferences`, `channel_links`, `messages`, `items`, `memories`, `agent_turns`, `attachments`, langganan & kuota) dengan `ScopedRepository` yang menegakkan kepemilikan baris, agent loop dengan tool item dan memori, pencarian hybrid, penjadwal pengingat, serta ingest media (unduh → S3 → speech-to-text untuk voice note, model multimodal untuk foto dan PDF, metadata untuk link → teksnya menempel ke pesan, potongannya masuk memori, lampirannya menempel ke item yang dibuat). |
| [`projects/waha`](../projects/waha) | Kanal WhatsApp: WAHA (engine NOWEB) di Docker. Masih edisi Core — satu sesi, tanpa kirim media; Plus dibutuhkan sebelum beta. |
| [`docker-compose.yml`](../docker-compose.yml) | PostgreSQL 16 + pgvector dan Redis untuk pengembangan lokal. |

## Status

Dokumen ini adalah **rancangan**. Implementasi berjalan di `projects/api` dan
`projects/app` — fondasi database, lapisan kepemilikan, autentikasi, sisi API
dari F01, CRUD item, adapter Telegram, agent loop dengan tool item, memori dan
percakapan durable, penjadwal pengingat, capture teks sampai dokumen,
Manajemen File F07, serta dashboard webnya.

Yang masih menganga: **kanal WhatsApp belum ada kodenya sama sekali**, jadi
F01 dan F12 sama-sama menunggu adapter WAHA dan pool nomornya
([F12](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/features/F12-ketahanan-kanal-whatsapp.md)). F02 masih menunggu
penanganan video, F05 menunggu sinkronisasi Google Calendar, dan F13 belum
dimulai. Keputusan yang sudah dikunci ada di [01-spesifikasi-produk.md](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/01-spesifikasi-produk.md#6-keputusan-yang-sudah-dikunci). Pertanyaan yang masih terbuka ada di bagian akhir dokumen yang sama.
