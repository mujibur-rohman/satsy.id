# Plan: Automation Test Chat WhatsApp & Telegram

Plan implementasi untuk AI/engineer yang akan membangun suite test chat otomatis Satsy. Kerjakan berurutan per fase. Setiap fase punya kriteria selesai, dan jangan lanjut ke fase berikutnya sebelum kriterianya terpenuhi.

**Katalog test case:** [test-case-chat.md](test-case-chat.md). Itu sumber kebenaran untuk *apa* yang dites. Dokumen ini menjelaskan *bagaimana* membangunnya.

---

## 0. Ringkasan

- Test mengirim pesan **palsu** tepat di pintu masuk channel dan menangkap balasan tepat di pintu keluarnya. Semua yang di tengah jalan sungguhan: adapter, gateway, antrean, agent, **AI asli dengan token asli**, format WhatsApp/Telegram, dan database.
- Tidak perlu HP, nomor WhatsApp, atau bot Telegram asli.
- Setiap case dicek di 2 tingkat: **(1) data di DB** dan **(2) bentuk balasan** (aturan F-01..F-16 di katalog).
- Hasil berupa laporan HTML berbentuk bubble chat per case.

```
 Test (Playwright, tanpa browser)
   │
   ├─ WhatsApp: POST webhook bertanda tangan HMAC ──► gateway :GATEWAY_PORT/webhooks/waha
   ├─ Telegram: taruh update di antrean fake ───────► gateway long-poll getUpdates (fake)
   │
   │            gateway ─► Redis queue ─► agent-worker (AI asli) ─► adapter.send()
   │                                                                   │
   ├─ WhatsApp: baca outbox fake WAHA (/api/sendText, /api/sendFile) ◄─┤
   ├─ Telegram: baca outbox fake Telegram (sendMessage, sendDocument) ◄┘
   │
   └─ Cek DB (items, memories, transaksi, attachments) + cek aturan format
```

---

## 1. Baca dulu (wajib sebelum menulis kode)

| File | Kenapa |
|---|---|
| [docs/qa/test-case-chat.md](test-case-chat.md) | Semua case, aturan F-xx, keputusan PO, dan gap yang diketahui |
| [projects/e2e/playwright.config.ts](../../projects/e2e/playwright.config.ts) | Cara suite web menyalakan stack. Suite chat meniru pola ini |
| [projects/e2e/support/env.ts](../../projects/e2e/support/env.ts) | Port, DB `satsy_e2e`, Redis index 9, env override |
| [projects/e2e/support/fake-services.mjs](../../projects/e2e/support/fake-services.mjs) | Server fake yang sudah ada (Resend, Tripay, OpenAI embeddings, S3). Fake WAHA dan Telegram ditambahkan di sini |
| [projects/e2e/support/db.ts](../../projects/e2e/support/db.ts) | `createUser()`, `sql()` |
| [projects/e2e/scripts/prepare.mjs](../../projects/e2e/scripts/prepare.mjs) | Guard nama DB harus mengandung `e2e`, migrasi, build |
| [projects/api/src/modules/gateway/whatsapp/waha.adapter.ts](../../projects/api/src/modules/gateway/whatsapp/waha.adapter.ts) | Webhook listener, verifikasi HMAC, `normalise()` payload, `sendOnce()` |
| [projects/api/src/modules/gateway/telegram/telegram.adapter.ts](../../projects/api/src/modules/gateway/telegram/telegram.adapter.ts) + [telegram-api.ts](../../projects/api/src/modules/gateway/telegram/telegram-api.ts) | Long polling, `normalise()`, `send()`, method Bot API yang dipakai |
| [projects/api/src/modules/conversations/conversation-worker.service.ts](../../projects/api/src/modules/conversations/conversation-worker.service.ts) | Penggabungan pesan beruntun (`BATCH_QUIET_MS = 1200`) dan pengiriman balasan |
| [projects/api/src/modules/agent/turn-evidence.ts](../../projects/api/src/modules/agent/turn-evidence.ts), [attachment-reply.ts](../../projects/api/src/modules/agent/attachment-reply.ts), [response-heading.ts](../../projects/api/src/modules/agent/response-heading.ts) | Template kartu, supaya parser aturan F-xx cocok dengan output nyata |
| `projects/api/src/database/migrations/` | Nama tabel dan kolom untuk assertion DB |

---

## 2. Aturan kerja (tidak boleh dilanggar)

1. **Jangan mengubah perilaku produk supaya test lulus.** Banyak case memang diharapkan gagal di awal (gap G1–G8 dan keputusan PO di katalog). Test yang gagal karena perilaku produk = temuan, bukan bug test. Catat di laporan.
2. **Satu-satunya perubahan kode produk yang diizinkan** adalah fase 1.1: alamat Telegram API bisa diatur lewat env, dengan default tetap `https://api.telegram.org`. Perubahan lain di `projects/api` harus ditanyakan dulu ke pemilik repo.
3. **Jangan pernah** mengarah ke database selain `satsy_e2e`. Pakai guard yang sudah ada di `prepare.mjs`.
4. **Jangan commit secret.** API key AI dibaca dari `projects/api/.env` milik developer, sama seperti suite web.
5. Suite web yang sudah ada (`npm test` di `projects/e2e`) **harus tetap lulus** dan tetap tidak memakai AI asli.
6. Suite chat **hanya jalan kalau diminta eksplisit** (`E2E_CHAT_REAL_AI=1`), karena memakai token berbayar.
7. Kode test pakai TypeScript, gaya mengikuti `projects/e2e` (ESM, tanpa semicolon, double quote).

---

## 3. Struktur file yang dibuat

```
projects/e2e/
├── playwright.chat.config.ts        # config terpisah untuk suite chat
├── chat/
│   ├── scenarios/                   # 1 file YAML per bagian katalog
│   │   ├── 01-pengingat.yaml        # RSP-REM-*
│   │   ├── 02-tugas.yaml            # RSP-TSK-*
│   │   ├── 03-acara.yaml            # RSP-EVT-*
│   │   ├── 04-catatan.yaml          # RSP-NOTE-*
│   │   ├── 05-file.yaml             # RSP-FILE-*
│   │   ├── 06-keuangan.yaml         # RSP-FIN-*
│   │   ├── 07-campuran.yaml         # RSP-MIX-*
│   │   ├── 08-umum.yaml             # RSP-GEN-*
│   │   ├── 09-persona.yaml          # RSP-PER-*
│   │   ├── 10-channel.yaml          # RSP-CH-*
│   │   └── 11-manusia.yaml          # RSP-HUM-*
│   ├── fixtures/                    # foto struk, KTP palsu, voice note .ogg, invoice.pdf, dll.
│   ├── support/
│   │   ├── channels.ts              # sendWhatsApp(), sendTelegram(), waitForReply(), expectNoReply()
│   │   ├── chat-user.ts             # createChatUser(): user + channel_links + preferensi
│   │   ├── db-expect.ts             # assertion DB: items, memories, transaksi, attachments
│   │   ├── rules.ts                 # aturan F-01..F-16 sebagai fungsi murni
│   │   ├── rules.spec.ts            # unit test aturan, pakai contoh kartu dari katalog §3
│   │   ├── time.ts                  # "besok 09:00" → Date di timezone user
│   │   ├── scenario.ts              # loader + validasi skema YAML
│   │   └── transcript.ts            # rekam setiap turn untuk laporan
│   ├── chat.spec.ts                 # generate 1 test per (case × channel × repeat)
│   └── report.mjs                   # laporan HTML bubble chat
└── support/fake-services.mjs        # + fake WAHA + fake Telegram
```

Tambahkan script di `projects/e2e/package.json`:

```json
"test:chat": "node scripts/prepare.mjs && playwright test -c playwright.chat.config.ts",
"test:chat:smoke": "node scripts/prepare.mjs && playwright test -c playwright.chat.config.ts --grep @smoke",
"report:chat": "node chat/report.mjs"
```

---

## 4. Fase 1: Infrastruktur

### 1.1 Telegram API bisa diarahkan ke fake (satu-satunya perubahan produk)

- `telegram-api.ts` sekarang memakai konstanta `BASE_URL = 'https://api.telegram.org'` untuk method call dan download file.
- Tambahkan env opsional `TELEGRAM_API_URL` di `env.validation.ts` dan `configuration.ts` (namespace `channels`). Default `https://api.telegram.org`.
- `TelegramApi` memakai nilai config itu untuk `bot<token>/<method>` dan `file/bot<token>/<path>`.
- Tambahkan unit test kecil bahwa default tidak berubah.
- Jangan ubah perilaku lain.

### 1.2 Fake WAHA (di `fake-services.mjs`)

`WAHA_URL` di env e2e sudah diarahkan ke fake-services. Tambahkan:

| Method | Path | Perilaku |
|---|---|---|
| GET | `/api/sessions/:session` | `{ status: "WORKING" }` (mungkin sudah ada, cek) |
| GET | `/api/sessions/:session/me` | `{ id: "6281100000000@c.us" }` |
| POST | `/api/sendText` | Simpan `{chatId, text, at}` ke outbox. Balas `{ id: "true_<chatId>_<random>" }` |
| POST | `/api/sendFile` | Simpan `{chatId, caption, file.filename, file.mimetype, size}` ke outbox. Balas id |
| POST | `/api/startTyping`, `/api/stopTyping`, `/api/sendSeen` | 200, catat saja |
| GET | `/api/files/:name` | Sajikan file dari `chat/fixtures/` (untuk media masuk) |
| GET | `/_e2e/wa/outbox?chatId=` | Semua pesan keluar untuk chat itu, urut waktu |
| DELETE | `/_e2e/wa/outbox?chatId=` | Kosongkan |

Grep semua path `this.api.request(` di folder `gateway/whatsapp` dan `groups` supaya tidak ada endpoint yang terlewat. Endpoint yang tidak dikenal: balas 404 dan **log** ke console fake supaya kelihatan.

### 1.3 Fake Telegram Bot API (di `fake-services.mjs`, prefix `/telegram`)

Set `TELEGRAM_API_URL=${URLS.mail}/telegram` dan `TELEGRAM_BOT_TOKEN=e2e-telegram-token` di env suite chat.

| Method | Perilaku |
|---|---|
| `getMe` | `{ ok: true, result: { id: 900000001, is_bot: true, first_name: "Satsy E2E", username: "satsy_e2e_bot" } }` |
| `getUpdates` | **Long poll**: kembalikan update dengan `update_id >= offset`. Kalau kosong, tahan request sampai ada update atau `timeout` detik habis |
| `sendMessage` | Simpan `{chat_id, text (HTML), parse_mode, reply_markup}` ke outbox. Balas `{ ok: true, result: { message_id, chat, date, text } }` |
| `sendDocument` | Simpan nama file dan ukuran. Balas message_id |
| `sendChatAction`, `answerCallbackQuery`, `setMyCommands`, dan method lain | `{ ok: true, result: true }` |
| `getFile` | `{ file_id, file_path: "<nama fixture>" }` |
| GET `/telegram/file/bot<token>/<path>` | Sajikan fixture |

Kontrol test:

| Path | Perilaku |
|---|---|
| POST `/_e2e/tg/updates` | Body: objek `message` atau `callback_query`. Fake menambahkan `update_id` naik dan melepaskan long poll yang sedang menunggu |
| GET/DELETE `/_e2e/tg/outbox?chatId=` | Sama seperti WA |

Grep semua nama method yang dipanggil di `telegram-api.ts` dan pastikan semuanya ditangani.

### 1.4 `playwright.chat.config.ts`

Proses yang harus menyala (lihat `projects/api/package.json` dan `src/*.ts`):

| Proses | Entry | Catatan |
|---|---|---|
| fakes | `support/fake-services.mjs` | Sama dengan suite web |
| api | `dist/main.js` | Untuk health dan endpoint yang mungkin dipakai seed |
| gateway | `dist/gateway.js` | WAHA webhook listener di `GATEWAY_PORT`, Telegram polling |
| agent-worker | `dist/agent-worker.js` | Pemroses percakapan dan AI |
| ingest-worker | `dist/ingest-worker.js` | Foto, PDF, voice note |
| scheduler | `dist/scheduler.js` | Hanya kalau ada case yang menunggu pengiriman pengingat |

Pakai `support/logged.mjs` seperti config web supaya log tiap proses masuk ke `reports/logs/<nama>.log`. Gateway dan worker tidak punya HTTP health, jadi pakai opsi `--ready="<baris log saat start>"` yang sudah didukung `logged.mjs`. Cari baris log start yang benar di masing-masing entry (contoh: gateway mencetak `Channel gateway started`).

Env tambahan khusus suite chat (di atas `apiProcessEnv`):

```ts
const chatEnv = {
  ...apiProcessEnv,
  TELEGRAM_BOT_TOKEN: "e2e-telegram-token",
  TELEGRAM_API_URL: `${URLS.mail}/telegram`,
  WAHA_API_KEY: "e2e-waha",
  WAHA_HOOK_HMAC_KEY: "e2e-waha-hmac",
  WAHA_SESSION: "default",
  // AI asli: ambil dari projects/api/.env developer
  AGENT_AI_PROVIDER: apiDotEnv.AGENT_AI_PROVIDER ?? "openai",
  OPENAI_API_KEY: apiDotEnv.OPENAI_API_KEY ?? "",
  OPENAI_BASE_URL: apiDotEnv.OPENAI_BASE_URL ?? "https://api.openai.com/v1",
  KIE_API_KEY: apiDotEnv.KIE_API_KEY ?? "",
}
```

Penting soal AI:
- Suite web mengarahkan `OPENAI_BASE_URL` ke fake (hanya embeddings, selain itu 503). Suite chat **harus** memakai endpoint asli, karena agent, vision (foto), dan transkripsi (voice note) semuanya butuh AI asli.
- Cek di `projects/api/src/config/` apakah chat, embeddings, vision, dan transkripsi memakai base URL yang sama. Kalau ya, semuanya ke endpoint asli. Itu tidak masalah, biayanya kecil.
- **Fail fast:** kalau `E2E_CHAT_REAL_AI !== "1"` atau key provider yang dipilih kosong, hentikan suite dengan pesan jelas sebelum menyalakan proses apa pun.

Setting runner:
- `workers`: default 2, bisa diatur `E2E_CHAT_WORKERS`. Setiap test punya user dan nomor chat sendiri, jadi bisa paralel.
- `retries: 0`. Pengulangan untuk case AI diatur oleh field `repeat` di skenario, bukan retry Playwright, supaya flaky tidak tersembunyi.
- `timeout`: 180 detik per test (multi-turn + AI).

### 1.5 User chat (`chat-user.ts`)

```ts
createChatUser({ plan = "pro", persona = "ramah", locale = "id-ID", timezone = "Asia/Jakarta", channel })
```

1. `createUser({ plan, locale, timezone, primaryChannel: channel })` dari `support/db.ts`.
2. Upsert `user_preferences (user_id, persona)`.
3. Insert `channel_links (user_id, channel, channel_user_id, verified_at = now(), is_active = true)`:
   - WhatsApp: `channel_user_id = "62899" + 8 digit acak + "@c.us"`.
   - Telegram: id numerik acak unik, misalnya `700000000 + n` (string).
4. Cek apakah ada kolom wajib lain di migrasi setelah `InitialSchema` (misalnya `ChannelUsername`). Isi yang perlu.
5. Kembalikan `{ user, channel, chatId }`. `afterEach` memanggil `deleteUser()`.

Kalau WhatsApp butuh plan tertentu (Free tidak boleh WhatsApp), default `pro` sudah aman.

### 1.6 Kirim dan tunggu (`channels.ts`)

```ts
send(ctx, turn): Promise<void>
waitForReply(ctx, { after, timeoutMs = 90_000, quietMs = 3_000 }): Promise<Reply>
expectNoReply(ctx, { waitMs = 10_000 }): Promise<void>
```

- **WhatsApp kirim:** body event WAHA:
  ```json
  { "event": "message", "session": "default", "me": { "id": "6281100000000@c.us" },
    "payload": { "id": "false_<chatId>_<uuid>", "from": "<chatId>", "fromMe": false,
                 "body": "<teks>", "timestamp": 1729650000, "hasMedia": false,
                 "replyTo": { "id": "<id pesan bot>" } } }
  ```
  Tanda tangan: `x-webhook-hmac = hex(HMAC-SHA512(WAHA_HOOK_HMAC_KEY, rawBody))`, `x-webhook-hmac-algorithm = sha512`. POST ke `http://localhost:${GATEWAY_PORT}/webhooks/waha`, dan harus mendapat 202.
  Media: `hasMedia: true`, `media: { url: "/api/files/<fixture>", mimetype, filename }`.
- **Telegram kirim:** POST `/_e2e/tg/updates` dengan `message: { message_id, from: { id, is_bot: false, first_name }, chat: { id, type: "private" }, date, text }`. Foto pakai `photo: [{ file_id, file_unique_id, file_size }]`, voice pakai `voice`, dokumen pakai `document`, reply pakai `reply_to_message: { message_id, from: { id: 900000001, is_bot: true } }`.
- **Menunggu balasan:** polling outbox fake tiap 300 ms. Begitu pesan pertama setelah `after` muncul, tunggu `quietMs` tanpa pesan baru, karena balasan panjang bisa dipecah jadi beberapa pesan dan file dikirim terpisah dari teks. Kembalikan semua pesan sebagai 1 `Reply` (`texts[]`, `files[]`, `buttons[]`, `raw[]`).
- **Tidak dibalas** (keputusan PO "ok/sip", sticker, lokasi, kontak, pesan kosong): tunggu sampai pesan masuk selesai diproses, lalu pastikan outbox tetap kosong. Cari di tabel `messages`/`agent_turns` kolom yang menandai pesan inbound sudah diproses, dan pakai itu sebagai sinyal. Fallback: tunggu tetap 10 detik.
- **Pesan beruntun** (RSP-HUM-001): kirim beberapa pesan dengan jeda yang ditentukan di skenario (`delayMs`) tanpa menunggu balasan, lalu tunggu 1 balasan.
- Untuk turn biasa: kirim turn berikutnya **setelah** balasan turn sebelumnya diterima.
- Simpan setiap kirim/terima ke transcript.

---

## 5. Fase 2: Aturan format, assertion DB, skenario

### 2.1 Skema skenario YAML

```yaml
- id: RSP-REM-001
  title: Pengingat sekali
  source: T                 # T | A | A→T (dari katalog). A dan A→T default repeat 3
  ref: CHRT-001
  tags: [smoke]             # smoke | target | later | manual
  channels: [whatsapp, telegram]   # default keduanya
  user: { persona: ramah, locale: id-ID, plan: pro }
  seed:                     # data yang dibuat sebelum turn pertama (opsional)
    items:
      - { kind: event, title: Standup tim, starts: "besok 15:30", ends: "besok 16:00" }
  turns:
    - user: "ingetin besok jam 9 bayar listrik"
      expect:
        db:
          items:
            count: { kind: reminder, equals: 1 }
            match: { kind: reminder, title: /listrik/i, due: "besok 09:00" }
        reply:
          rules: [F-01, F-02, F-03, F-04, F-05, F-06, F-10, F-11]
          heading: "Pengingat terpasang"
          contains: ["09.00"]
          notContains: ["FREQ="]
```

Bentuk turn khusus:

```yaml
    - burst: ["ingetin", "besok", "jam 9", "bayar listrik"]   # dikirim beruntun
      delayMs: 400
    - user: "batal"
      replyTo: previous     # quote ke pesan bot terakhir
    - attachment: { file: struk.jpg, caption: null }
    - waTypeOverride: sticker   # payload khusus: sticker, location, vcard, reaction
    - after: "3h"           # majukan "riwayat" (lihat catatan waktu di bawah)
  expect:
    noReply: true
```

`scenario.ts` memvalidasi skema (pakai `zod`, sudah dipakai di api) dan gagal dengan pesan jelas kalau ada field salah. Setiap ID RSP di katalog harus muncul tepat 1× di YAML. Buat cek otomatis yang membandingkan daftar ID di [test-case-chat.md](test-case-chat.md) dengan ID di YAML, lalu cetak ID yang hilang atau dobel.

### 2.2 Waktu (`time.ts`)

- Ekspresi relatif (`"besok 09:00"`, `"lusa 14:00"`, `"now+10m"`, `"senin depan 08:30"`, `"akhir bulan"`) dihitung **saat test berjalan** di timezone user, bukan di timezone mesin.
- Toleransi: `now+Nm` ±2 menit, waktu tetap harus persis.
- **Guard tengah malam:** kalau sisa waktu ke 00.00 WIB kurang dari 15 menit, skip case yang memakai "besok/lusa/hari ini" dengan alasan yang jelas. Lebih baik skip daripada salah.
- Case "lanjut setelah 3 jam" (RSP-HUM-005): jangan benar-benar menunggu. Geser `created_at` pesan sebelumnya di DB mundur 3 jam. Kalau ternyata konteks diambil dari tempat lain (Redis/state), tandai `later` dan catat alasannya.

### 2.3 Assertion DB (`db-expect.ts`)

Buat helper per jenis data, scoped ke `user_id` test:
- `items`: kind, title, `due_at`, `ends_at`, `all_day`, `recurrence` (RRULE), `recurrence_until`, `lead_minutes`, status, priority, tags, `deleted_at`.
- `memories`: kind, title, content.
- Transaksi keuangan: cari nama tabelnya di migrasi (tidak ada di `InitialSchema`). Field: type, `amount_idr`, category, `payment_source`, `occurred_at`, status (`needs_review`/`confirmed`).
- `attachments`: ada, nama file, terhubung ke item/transaksi.
- Matcher: string persis, `/regex/i`, waktu relatif (lewat `time.ts`), `count`.
- Default setiap turn: **tidak ada data lain yang berubah** di luar yang diharapkan. Snapshot jumlah baris per tabel sebelum turn, lalu bandingkan sesudahnya. Ini menangkap duplikat dan mutasi diam-diam.

### 2.4 Aturan format (`rules.ts`)

- Setiap aturan F-01..F-16 jadi fungsi murni `(reply: Reply, ctx) => RuleResult[]` dengan pesan gagal yang manusiawi (contoh: `F-05: ditemukan UUID "3f2a…" di baris 4`).
- `ctx` berisi persona, locale, channel, dan data DB hasil turn (untuk F-02 judul persis, F-04 jam cocok).
- Untuk Telegram, cek dari teks HTML yang terkirim (`<b>…</b>`), lalu ubah ke teks polos untuk aturan lain.
- Untuk WhatsApp, aksi tombol dikirim sebagai teks `label: value` di akhir pesan (lihat `sendOnce`). Perhitungkan ini di F-14.
- Hitung emoji dengan `\p{Extended_Pictographic}`.
- `rules.spec.ts`: setiap contoh kartu di katalog §3 harus **lulus** aturan yang relevan, dan beberapa contoh buruk buatan sendiri (ada `**`, ada UUID, ada `FREQ=DAILY`, 2 pertanyaan) harus **gagal**. Jalankan dengan Playwright test runner biasa, tanpa AI.

### 2.5 Generator test (`chat.spec.ts`)

- Untuk setiap skenario × channel × repeat → 1 `test()` bernama `RSP-REM-001 [whatsapp] #1 Pengingat sekali`.
- Tag `target` → `test.skip` dengan alasan "menunggu gap Gx". Tag `later`/`manual` → skip dengan alasan.
- Satu test = user baru → seed → jalankan turn berurutan → assertion DB dan aturan per turn → simpan transcript → hapus user.
- **Kumpulkan semua kegagalan dalam satu turn** (DB dan aturan) sebelum menggagalkan test, supaya laporan menampilkan semuanya, tidak berhenti di kegagalan pertama.
- Lampirkan transcript JSON ke hasil test (`testInfo.attach`).

---

## 6. Fase 3: Isi semua skenario

Urutan: 4.1 → 4.10 (perilaku inti), lalu 4.11 (chat manusia).

- Salin input, data, dan bentuk balasan dari katalog apa adanya. Kalau katalog ambigu, pilih tafsiran yang paling ketat dan tulis komentar `# asumsi: ...` di YAML.
- **Kasus yang belum bisa dijalankan otomatis**, beri tag dan alasan:
  - `target`: semua yang bertanda `@target` di katalog (baris aksi, reply-to kartu, judul gabungan F-16, dsb.).
  - `later`: chat grup (RSP-CH-005), kegagalan layanan (RSP-GEN-008, tool timeout), energy race, dan apa pun yang butuh fault injection. Untuk energy habis (RSP-GEN-009), coba set data `usage_counters` agar sisa 0. Kalau bisa, jangan di-skip.
  - `manual`: hanya kalau benar-benar tidak mungkin disimulasikan.
- Fixture media yang perlu dibuat di `chat/fixtures/`: struk jelas, struk buram, foto KTP **palsu** (jangan data asli), foto pengumuman, foto kartu antrian dengan 2 jadwal, invoice PDF, PDF tagihan, voice note `.ogg` (rekam dengan TTS: "ingetin besok jam 9 bayar listrik", "beli bensin dua ratus ribu", versi dengan filler "eee... apa ya").
- Tandai 10–15 case penting sebagai `smoke` (minimal 1 per fitur di kedua channel), supaya ada run cepat.

---

## 7. Fase 4: Laporan

`chat/report.mjs` membaca `reports/chat/results.json` dan transcript, lalu membuat `reports/chat/index.html`:

- Ringkasan: total, lulus, gagal, skip, per bagian (REM, TSK, ...) dan per channel. Jumlah flaky = case `A` yang lulus sebagian dari `repeat`.
- Per case: bubble chat (user kanan, Satsy kiri) persis seperti terlihat di HP. Bold dirender, tombol Telegram tampil sebagai tombol.
- Di bawah setiap balasan bot: daftar aturan yang gagal (merah) dan diff DB (diharapkan vs kenyataan).
- Filter: hanya yang gagal, per channel, per sumber (T/A).
- Kolom "Perbaiki di": **template** kalau sumber T, **prompt** kalau A, keduanya kalau A→T (dari katalog §1).
- Kalau token per turn tersimpan di DB (`agent_turns`), tampilkan total token per run.
- Satu file HTML mandiri, tanpa CDN, supaya bisa dibuka offline.

---

## 8. Fase 5 (nanti, di luar scope sekarang): channel asli

Untuk 5–10 smoke test sebelum rilis, di atas suite ini:
- Telegram: akun user kedua yang dijalankan script (GramJS), chat ke bot staging.
- WhatsApp: nomor kedua lewat sesi WAHA terpisah, chat ke nomor Satsy staging, dengan jeda beberapa detik antar pesan.
- Pakai skenario YAML yang sama, ganti lapisan `channels.ts` saja.

Jangan dikerjakan sebelum fase 1–4 selesai dan disetujui.

---

## 9. Kriteria selesai per fase

| Fase | Selesai kalau |
|---|---|
| 1 | `npm run test:chat:smoke` dengan 1 skenario (RSP-REM-001) lulus di **WhatsApp dan Telegram** memakai AI asli. Item benar-benar ada di DB, balasan tertangkap di outbox. `npm test` (suite web) tetap lulus. Unit test default `TELEGRAM_API_URL` lulus |
| 2 | `rules.spec.ts` lulus. Skema YAML tervalidasi. Cek "ID katalog vs YAML" berjalan. 5 skenario dari bagian berbeda jalan end-to-end |
| 3 | Semua ID RSP di katalog ada di YAML (cek otomatis bersih). Semua case tanpa tag skip benar-benar dijalankan. Daftar case yang di-skip beserta alasannya ada di laporan |
| 4 | `npm run report:chat` menghasilkan HTML. Case gagal menampilkan bubble, aturan gagal, dan diff DB |

Setelah fase 3, jalankan suite penuh sekali dan serahkan ke pemilik repo:
1. Laporan HTML.
2. Daftar case gagal, dikelompokkan: **gap yang sudah diketahui** (G1–G8 dan keputusan PO di katalog) vs **temuan baru**.
3. Perkiraan biaya token satu run penuh.
4. Daftar case flaky (lulus 1–2 dari 3).

---

## 10. Hal yang perlu ditanyakan ke pemilik repo kalau ditemukan

- Ada endpoint/metode channel yang dipakai produk tapi tidak bisa dipalsukan tanpa mengubah kode produk.
- Model AI yang dipakai suite berbeda dari produksi (misalnya env dev memakai model lebih murah). Laporkan modelnya di laporan.
- Case yang ekspektasinya bertentangan dengan katalog atau dengan case lain.
- Biaya satu run penuh jauh melebihi perkiraan (misalnya lebih dari 2× jumlah turn × biaya rata-rata per turn).
