# Arsitektur Teknis

Versi 0.2 · 2026-09-04

## 1. Batasan yang membentuk arsitektur

Empat batasan menentukan hampir semua keputusan di dokumen ini.

1. **Sesi WhatsApp adalah proses stateful berumur panjang.** satsy memakai [WAHA](https://waha.devlike.pro/) — server self-hosted yang membungkus otomasi WhatsApp Web di belakang REST API dan webhook. WAHA memegang koneksi WebSocket per nomor, jadi ia tidak bisa dijalankan di serverless dan tidak bisa di-scale tanpa sharding per-nomor. Detail di [F12](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/features/F12-ketahanan-kanal-whatsapp.md).
2. **Pekerjaan terjadwal adalah jalur kritis, bukan pelengkap.** Pengingat yang telat 10 menit adalah cacat produk.
3. **Biaya AI adalah biaya variabel terbesar.** Arsitektur harus membuat caching prompt bekerja secara struktural, bukan sebagai optimasi belakangan.
4. **Kanal harus bisa ditukar.** WhatsApp non-resmi mungkin harus diganti ke API resmi dengan pemberitahuan mendadak.

## 2. Diagram komponen

```
                    ┌─────────────┐   ┌─────────────────────┐
                    │  Telegram   │   │  WhatsApp           │
                    │  Bot API    │   │  ┌───────────────┐  │
                    │             │   │  │ WAHA (Docker) │  │
                    │             │   │  │ engine NOWEB  │  │
                    │             │   │  │ n sesi/nomor  │  │
                    │             │   │  └───────────────┘  │
                    └──────┬──────┘   └──────────┬──────────┘
                           │            REST ▲   │ webhook
                           │                 │   ▼
                    ┌──────▼─────────────────────────┐
                    │      Channel Gateway           │
                    │  ┌─────────┐   ┌───────────┐   │
                    │  │ TG      │   │ WA        │   │
                    │  │ Adapter │   │ Adapter   │   │
                    │  └─────────┘   └───────────┘   │
                    │   normalisasi ke InboundMsg    │
                    └───────────────┬────────────────┘
                                    │
                            ┌───────▼────────┐
                            │  Redis Queue   │
                            │   (BullMQ)     │
                            └───────┬────────┘
                                    │
        ┌───────────────────────────┼───────────────────────────┐
        │                           │                           │
┌───────▼────────┐        ┌─────────▼─────────┐      ┌──────────▼─────────┐
│  Ingest Worker │        │   Agent Worker    │      │ Scheduler Worker   │
│                │        │                   │      │                    │
│ • unduh media  │        │ • ambil memori    │      │ • pengingat jatuh  │
│ • STT voice    │        │ • panggil OpenAI  │      │   tempo            │
│ • OCR/ekstrak  │        │ • jalankan tool   │      │ • evening review   │
│ • embedding    │        │ • susun balasan   │      │ • evening review   │
└───────┬────────┘        └─────────┬─────────┘      │ • deteksi nudge    │
        │                           │                └──────────┬─────────┘
        └───────────┬───────────────┴───────────────────────────┘
                    │
       ┌────────────▼────────────┐        ┌──────────────────┐
       │  PostgreSQL + pgvector  │        │     AWS S3       │
       │  • pengguna, item       │        │  • media & file  │
       │  • memori + embedding   │        │  • terenkripsi   │
       │  • jadwal, langganan    │        └──────────────────┘
       └─────────────────────────┘
                    ▲
                    │
       ┌────────────┴────────────────────┐
       │        REST API (NestJS)        │
       │  • auth, item, memori, langganan│
       │  • webhook payment gateway      │
       │  • /docs (OpenAPI)              │
       └────────────▲────────────────────┘
                    │ HTTPS
       ┌────────────┴────────────┐
       │   Next.js (dashboard)   │
       │   + landing             │
       └─────────────────────────┘
```

Gateway, worker, dan REST API adalah satu basis kode NestJS yang dijalankan
sebagai proses berbeda dengan modul yang berbeda — bukan empat aplikasi terpisah.
Yang memisahkan mereka adalah siklus hidup dan penskalaannya, bukan bahasanya.

## 3. Komponen

### 3.1 Channel Gateway

Satu-satunya bagian sistem yang tahu tentang Telegram atau WhatsApp. Semua komponen lain hanya melihat tipe netral.

```ts
// Kontrak yang harus dipenuhi setiap adapter kanal.
export interface ChannelAdapter {
  readonly channel: "telegram" | "whatsapp";

  // Mulai menerima pesan. Memanggil onMessage untuk setiap pesan masuk.
  start(onMessage: (msg: InboundMessage) => Promise<void>): Promise<void>;

  // Kirim balasan. Melempar ChannelUnavailableError kalau kanal sedang mati.
  send(to: ChannelAddress, msg: OutboundMessage): Promise<SendResult>;

  // Unduh media yang direferensikan pesan masuk.
  fetchMedia(ref: MediaRef): Promise<Buffer>;

  // Status kesehatan untuk failover dan halaman status.
  health(): Promise<ChannelHealth>;
}

export interface InboundMessage {
  channel: "telegram" | "whatsapp";
  channelUserId: string;      // chat id TG, atau JID WA
  channelMessageId: string;
  receivedAt: Date;
  text?: string;
  media?: MediaRef[];
  replyToMessageId?: string;
  raw: unknown;               // simpan untuk debugging, jangan dipakai di luar adapter
}

export interface OutboundMessage {
  text: string;
  buttons?: QuickAction[];    // adapter menerjemahkan sesuai kemampuan kanal
  media?: OutboundMedia;
  idempotencyKey: string;     // wajib — mencegah kirim ganda saat retry
}
```

Kenapa `idempotencyKey` wajib: worker bisa mati setelah mengirim tapi sebelum menandai selesai. Tanpa kunci idempotensi, retry akan mengirim ulang pengingat yang sama.

Kedua adapter memenuhi kontrak yang sama, tapi bentuknya berbeda. Adapter Telegram memakai Bot API langsung. Adapter WhatsApp adalah klien HTTP ke WAHA untuk mengirim, ditambah endpoint webhook untuk menerima — jadi `start()` di sisi WhatsApp berarti mendaftarkan webhook, bukan membuka koneksi sendiri. Batas HTTP ini justru membuat abstraksinya lebih tegas: tidak ada satu pun tipe milik pustaka WhatsApp yang bocor ke luar adapter.

Perbedaan kemampuan kanal ditangani di adapter, bukan bocor ke atas:

| Kemampuan | Telegram | WhatsApp (WAHA) |
|-----------|----------|--------------------|
| Tombol inline | Native (`inline_keyboard`) | Tidak ada — diturunkan jadi daftar bernomor "balas 1/2/3" |
| Edit pesan | Ya | Terbatas |
| Ukuran file | 20 MB unduh bot | ~16 MB praktis |
| Voice note | Ya (OGG/Opus) | Ya (OGG/Opus) |
| Format teks | MarkdownV2 / HTML | Markdown terbatas (`*tebal*`, `_miring_`) |

### 3.2 Ingest Worker

Menerima media mentah dan mengubahnya jadi teks plus metadata sebelum agent melihatnya. Dipisah dari Agent Worker karena pekerjaannya lambat, terikat I/O, dan hasilnya bisa di-cache.

- **Voice note** → speech-to-text. Whisper (self-host `faster-whisper`, atau Groq untuk kecepatan). Bahasa Indonesia dengan campur kode Inggris harus jadi kasus uji utama.
- **Gambar** → deskripsi + ekstraksi teks. Dikirim ke OpenAI sebagai item konten `input_image`; untuk struk dan tagihan, hasilnya diminta terstruktur.
- **PDF** → dikirim sebagai item konten `input_file`. PDF panjang di-chunk sebelum di-embed.
- **Link** → ambil judul, deskripsi, dan teks utama.

Setiap hasil ingest disimpan supaya file yang sama tidak diproses dua kali.

### 3.3 Agent Worker

Inti sistem. Detail penuh di [04-desain-ai-agent.md](04-desain-ai-agent.md). Ringkasnya:

1. Muat konteks pengguna (preferensi, zona waktu, paket langganan)
2. Ambil memori yang relevan lewat pencarian hybrid
3. Susun prompt dengan urutan yang stabil untuk caching
4. Panggil OpenAI dengan tool
5. Jalankan tool, ulangi sampai selesai
6. Susun balasan dan serahkan ke Channel Gateway

### 3.4 Scheduler Worker

Yang mengirim pesan satsy sendiri. Satu jenis pekerjaan:

| Jenis | Pemicu | Sifat |
|-------|--------|-------|
| **Pengingat jatuh tempo** | Waktu spesifik per item | Presisi menit. Dijadwalkan saat item dibuat. |

Presisi pengingat dijaga dengan BullMQ delayed job, bukan polling tabel tiap menit. Polling menit adalah cara paling umum fitur ini rusak diam-diam saat jumlah pengguna naik.

**Zona waktu adalah sumber bug utama di sini.** Indonesia punya tiga (WIB/WITA/WIT), dan pengguna bepergian. Semua timestamp disimpan UTC; semua penjadwalan dihitung dari `users.timezone` (IANA, misal `Asia/Jakarta`). Perubahan zona waktu menjadwalkan ulang semua pengingat pengguna itu.

### 3.5 REST API

Aplikasi NestJS yang menjadi satu-satunya pintu tulis ke database bagi klien di
luar worker. Isinya autentikasi, CRUD item, pencarian memori, langganan, dan
endpoint webhook payment gateway.

Alasan lapisan ini ada meski dashboard bisa saja query database langsung:
aturan bisnis yang sama dipakai bot, worker, dan dashboard. Kalau dashboard
punya jalur tulisnya sendiri, aturan seperti kuota, kepemilikan item, dan
audit trail harus ditulis dua kali — dan yang kedua akan tertinggal.

Kontrak API didokumentasikan sebagai OpenAPI yang dihasilkan dari kode
(`@nestjs/swagger`), bukan ditulis tangan, supaya dokumen tidak bisa
menyimpang dari implementasi. Tersedia di `/docs`.

Detail implementasi dan konvensi ada di [`projects/api/README.md`](../projects/api/README.md).

### 3.6 Dashboard Web

Next.js App Router. Menangani landing page, sesi login, dan dashboard. Seluruh
data diambil lewat REST API — tidak ada koneksi database dari sisi web. Bisa
serverless: tidak ada state berumur panjang di sini. Detail di [F10](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/features/F10-dashboard-web.md).

## 4. Stack yang direkomendasikan

| Lapisan | Pilihan | Alasan |
|---------|---------|--------|
| Bahasa | TypeScript | Satu bahasa dari bot sampai dashboard |
| Runtime backend | Node.js 22 LTS | Dukungan penuh untuk dekorator dan ekosistem NestJS |
| Framework backend | NestJS 12 (ESM) | Modul, DI, dan lifecycle hook yang sama untuk API maupun worker — satu basis kode, bukan dua toolchain |
| Kontrak API | OpenAPI via `@nestjs/swagger` | Dokumen dihasilkan dari kode, jadi tidak bisa menyimpang dari implementasi |
| Validasi masukan | zod (env) + class-validator (DTO) | Konfigurasi salah menghentikan proses saat boot, bukan saat request pertama |
| Web | Next.js 15 App Router | Landing dan dashboard; klien REST API, tanpa akses database |
| Database | PostgreSQL 16 + pgvector | Relasional dan pencarian vektor tanpa layanan kedua |
| Antrean & penjadwalan | BullMQ di atas Redis | Delayed job, retry, dead-letter queue — sudah matang |
| Penyimpanan objek | AWS S3 | **Diputuskan** — akun AWS sudah ada, jadi tidak menambah vendor baru. Biaya egress-nya nyata, tidak seperti R2; lihat catatan penyimpanan di [05](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/05-unit-economics.md#3-biaya-ai-percakapan-per-bulan). Kode berbicara S3, jadi pindah ke R2 atau MinIO cuma ganti endpoint |
| LLM | OpenAI (`gpt-4o-mini` / `gpt-5.6-sol`) | Lihat [04](04-desain-ai-agent.md) dan [05](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/05-unit-economics.md) |
| STT | Whisper (self-host atau Groq) | Kualitas bahasa Indonesia |
| Embedding | Model multilingual dengan dukungan bahasa Indonesia kuat | Wajib diuji dengan kalimat campur kode |
| Kanal WhatsApp | WAHA Plus, engine `NOWEB` | Multi-sesi, kirim media, dan penyimpanan sesi ke Postgres hanya ada di Plus. Engine tanpa browser supaya banyak sesi muat per host. Lihat [F12](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/features/F12-ketahanan-kanal-whatsapp.md#32-pemilihan-engine) |
| Pembayaran | Tripay | Closed payment QRIS, callback bertanda tangan, dan pemeriksaan status transaksi |
| Hosting worker | VPS (Singapura atau Indonesia) | WAHA dan scheduler butuh proses stateful |
| Hosting web | Vercel | Cocok untuk Next.js |
| Observability | Log terstruktur + Sentry + dashboard metrik | Lihat bagian 7 |

## 5. Alur data

### 5.1 Pesan masuk

```
Pengguna kirim voice note di WhatsApp
  → WA Adapter menormalkan jadi InboundMessage, menyimpan ref media
  → antre ke queue "ingest"
  → Ingest Worker unduh audio, jalankan STT, hasilkan teks
  → antre ke queue "agent"
  → Agent Worker ambil memori, panggil OpenAI dengan tool
  → model panggil tool create_reminder
  → tool tulis ke Postgres, jadwalkan BullMQ delayed job
  → Agent Worker susun balasan konfirmasi
  → Channel Gateway kirim lewat WA Adapter
  → tandai selesai
```

Target latensi ujung ke ujung: **< 4 detik untuk teks, < 8 detik untuk voice note.** Di atas itu terasa rusak. Kalau Ingest melebihi 3 detik, kirim tanda "sedang mengetik" lebih dulu. Selama model menyusun balasan, tanda "sedang mengetik" dikirim saat panggilan dimulai dan diulang tiap 4 detik sampai balasan siap.

### 5.2 Pengingat keluar

```
Delayed job jatuh tempo untuk satu item
  → baca ulang itemnya; kalau sudah selesai, ditunda, atau dihapus → berhenti
  → susun pesannya
  → kirim lewat kanal utama pengguna; kalau gagal, coba kanal cadangan
  → tandai notified_at supaya worker yang restart tidak mengirim dua kali
```

## 6. Deployment

```
VPS
  ├─ kontainer waha-1     (WAHA Core, 10–20 sesi nomor)
  ├─ kontainer waha-2     (WAHA Core, 10–20 sesi nomor)
  ├─ proses api           (REST API, bisa banyak di belakang reverse proxy)
  ├─ proses gateway       (adapter TG + penerima webhook WAHA)
  ├─ proses agent-worker  (bisa banyak, stateless)
  ├─ proses scheduler     (satu instance, pakai lock supaya tidak ganda)
  ├─ Redis
  └─ PostgreSQL (atau managed, mis. Supabase / Neon)

Vercel
  └─ Next.js: landing, dashboard (klien REST API)
```

**Yang bisa di-scale horizontal:** REST API, agent worker, ingest worker, dan kontainer WAHA (tambah kontainer, bagi nomornya).
**Yang tidak bisa:** satu sesi WhatsApp (terikat satu nomor), scheduler (harus tunggal atau pakai leader election).

WAHA sanggup menjalankan banyak sesi dalam satu kontainer, tapi sengaja dibatasi 10–20 per kontainer: satu kontainer yang memegang semua sesi adalah titik kegagalan tunggal yang mematikan seluruh WhatsApp sekaligus saat restart.

State sesi disimpan di PostgreSQL lewat dukungan penyimpanan WAHA, bukan di volume file, supaya kontainer bisa pindah host tanpa memindai QR ulang. Tersedia di Core sejak rilis 2026.6.1 ([F12 §3.1](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/features/F12-ketahanan-kanal-whatsapp.md)).

Ukuran VPS sengaja tidak dicantumkan. Konsumsi memori per sesi WhatsApp bervariasi terlalu jauh antar engine dan beban untuk direncanakan dari angka yang beredar di internet — ukur sendiri di beta ([F12](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/features/F12-ketahanan-kanal-whatsapp.md#32-pemilihan-engine)).

## 7. Observability

Metrik yang wajib ada sejak hari pertama, karena tanpa ini kegagalan terjadi diam-diam:

| Metrik | Alarm kalau |
|--------|-------------|
| Keterlambatan pengiriman pengingat | p95 > 60 detik |
| Panjang antrean per queue | Bertambah 5 menit berturut-turut |
| Status sesi WhatsApp per nomor | Ada yang tidak terhubung > 2 menit |
| `input_tokens_details.cached_tokens` dari respons OpenAI | Nol pada permintaan berulang — artinya caching rusak |
| Biaya AI per pengguna aktif harian | Melebihi ambang harian |
| Tingkat kegagalan tool | > 2% |

Metrik cache disebut khusus karena kegagalan caching prompt tidak memunculkan error apa pun — permintaan tetap berhasil, tagihannya saja yang naik berlipat.

## 8. Penanganan kesalahan

| Kegagalan | Penanganan |
|-----------|------------|
| OpenAI API timeout | Retry 2× dengan backoff; kalau tetap gagal, balas "Lagi ada gangguan, coba lagi sebentar ya" dan simpan pesan untuk diproses ulang |
| OpenAI kembalikan item konten bertipe `refusal` | Catat, balas dengan pesan netral, jangan tampilkan detail internal. Fallback ke model lain ditulis di sisi klien — tidak ada fallback sisi server. |
| Tool gagal (mis. database down) | Kembalikan `function_call_output` yang isinya menjelaskan kegagalan supaya model bisa meneruskannya ke pengguna; jangan diam |
| Sesi WhatsApp putus | [F12](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/features/F12-ketahanan-kanal-whatsapp.md) — failover, lalu beri tahu pengguna lewat Telegram |
| STT gagal | Balas "Suaranya kurang jelas, boleh diketik?" — jangan diam |
| Pengiriman pesan gagal | Retry dengan `idempotencyKey`; setelah 3× gagal, masuk dead-letter dan kirim lewat kanal cadangan |
| Pengguna melebihi kuota | Balas dengan penjelasan dan tautan upgrade; jangan abaikan pesannya. Anggaran giliran AI diperiksa sebelum model dipanggil; kuota per jenis ditegakkan di `ItemsService`, satu tempat untuk REST maupun tool ([F11 §7](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/features/F11-langganan-dan-pembayaran.md#7-penegakan-kuota)) |
| Giliran AI gagal setelah kuota dipotong | Kembalikan kuotanya. Pengguna tidak boleh membayar kegagalan sistem, dan counter yang hanya naik akan menghanguskan kuota orang secara diam-diam |

Aturan yang berlaku umum: **satsy tidak pernah diam.** Pesan yang tidak dibalas lebih merusak kepercayaan daripada balasan yang mengakui kegagalan.

## 9. Strategi pengujian

| Lapisan | Cara | Yang diuji |
|---------|------|-----------|
| Parsing waktu bahasa Indonesia | Tabel kasus uji | "besok pagi", "lusa jam 3", "tiap senin", "minggu depan", "abis magrib", "tanggal 17" |
| Klasifikasi capture | Eval set berlabel, minimal 200 contoh nyata | Akurasi ≥ 90%; regresi terdeteksi sebelum rilis |
| Agent loop | Integration test dengan LLM sungguhan | Pemilihan tool, jumlah giliran, penanganan error |
| Caching prompt | Assertion di integration test | Permintaan kedua harus punya `usage.input_tokens_details.cached_tokens > 0` |
| Penjadwalan | Test dengan waktu palsu | DST tidak relevan di Indonesia, tapi perpindahan zona waktu relevan |
| Adapter kanal | Kontrak test yang sama untuk kedua adapter | Kedua adapter harus lulus suite identik |
| REST API | Test e2e HTTP dengan pipe dan filter global yang sama seperti produksi | Status code, bentuk envelope error, dan penolakan field yang tidak dikenal |

Eval set klasifikasi capture adalah aset paling berharga di proyek ini. Bangun dari pesan nyata sejak beta pertama, dan jalankan setiap kali prompt berubah.
