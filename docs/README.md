# Dokumentasi satsy.id

Asisten AI personal lewat Telegram & WhatsApp. Bukan tempat menyimpan — tapi seseorang yang mengingatkan.

Terakhir diperbarui: 2026-09-04

## Dokumen inti

| # | Dokumen | Isi |
|---|---------|-----|
| 00 | [Riset Pasar & Kompetitor](00-riset-pasar-dan-kompetitor.md) | Memoris, Dola, Martin, pemain lokal, temuan ekonomi WhatsApp, data retensi |
| 01 | [Spesifikasi Produk](01-spesifikasi-produk.md) | Visi, positioning, persona, prinsip produk, roadmap fase, metrik |
| 02 | [Arsitektur Teknis](02-arsitektur-teknis.md) | Komponen, alur data, stack, deployment |
| 03 | [Model Data](03-model-data.md) | Skema database lengkap |
| 04 | [Desain AI & Agent](04-desain-ai-agent.md) | Routing model, tool, memori, prompt, guardrail |
| 05 | [Unit Economics](05-unit-economics.md) | Biaya per user, harga, margin, batas wajar pakai |
| 06 | [Privasi, Keamanan & UU PDP](06-privasi-keamanan-pdp.md) | Enkripsi, retensi, hak subjek data, kepatuhan |

## Spesifikasi per fitur

| ID | Fitur | Fase | Spec |
|----|-------|------|------|
| F01 | Onboarding & Penautan Kanal | 1 | [F01](features/F01-onboarding-dan-kanal.md) · alur Telegram jalan ujung ke ujung, WhatsApp belum |
| F02 | Smart Capture | 1 | [F02](features/F02-smart-capture.md) · teks jalan lewat `create_item`, media belum |
| F03 | Pengingat | 1 | [F03](features/F03-pengingat.md) · penjadwal jalan, parsing waktu belum |
| F04 | Tugas | 1 | [F04](features/F04-tugas.md) · CRUD & bahasa alami jalan, deteksi mandek belum |
| F05 | Kalender & Acara | 2 | [F05](features/F05-kalender-acara.md) |
| F06 | Memori & Pencarian | 1 | [F06](features/F06-memori-dan-pencarian.md) · pencarian hybrid jalan, potongan dokumen belum |
| F07 | Brankas Dokumen & Data Penting | 2 | [F07](features/F07-brankas-dokumen.md) |
| F08 | Asisten Proaktif | 1 | [F08](features/F08-asisten-proaktif.md) |
| F09 | Persona & Preferensi | 2 | [F09](features/F09-persona-dan-preferensi.md) |
| F10 | Dashboard Web | 2 | [F10](features/F10-dashboard-web.md) |
| F11 | Langganan & Pembayaran | 1 | [F11](features/F11-langganan-dan-pembayaran.md) |
| F12 | Kanal WhatsApp (WAHA) & Ketahanannya | 1 | [F12](features/F12-ketahanan-kanal-whatsapp.md) |
| F13 | Grup & Paket Bareng | 2 | [F13](features/F13-grup-dan-paket-bareng.md) |

## Kode

| Path | Isi |
|------|-----|
| [`projects/api`](../projects/api) | REST API NestJS 12 + OpenAPI. Kerangka (config, validasi, envelope error, health check) plus lapisan database TypeORM: entity dan migrasi pertama untuk `users`, `user_preferences`, `channel_links`, `channel_link_codes`, `messages`, `items`, serta `ScopedRepository` yang menegakkan kepemilikan baris dan soft delete. |
| [`projects/waha`](../projects/waha) | Kanal WhatsApp: WAHA (engine NOWEB) di Docker. Masih edisi Core — satu sesi, tanpa kirim media; Plus dibutuhkan sebelum beta. |
| [`docker-compose.yml`](../docker-compose.yml) | PostgreSQL 16 + pgvector dan Redis untuk pengembangan lokal. |

## Status

Dokumen ini adalah **rancangan**. Implementasi baru dimulai di `projects/api` —
sejauh ini fondasi database, lapisan kepemilikan, autentikasi, dan sisi API
dari F01, CRUD item, dan adapter Telegram. Belum ada fitur yang selesai utuh —
F01 menunggu pool nomor WhatsApp ([F12](features/F12-ketahanan-kanal-whatsapp.md)),
F06 masih menunggu potongan dokumen, dan F02 masih menunggu penanganan media. Keputusan yang sudah dikunci ada di [01-spesifikasi-produk.md](01-spesifikasi-produk.md#6-keputusan-yang-sudah-dikunci). Pertanyaan yang masih terbuka ada di bagian akhir dokumen yang sama.
