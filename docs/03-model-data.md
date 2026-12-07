# Model Data

Versi 0.1 · 2026-09-04 · PostgreSQL 16 + pgvector

## Prinsip

1. **Semua timestamp `timestamptz`, disimpan UTC.** Zona waktu pengguna hanya dipakai saat menampilkan dan menjadwalkan.
2. **Satu tabel `items` untuk pengingat, tugas, catatan, dan acara.** Keempatnya berbagi 80% kolom dan sering berubah bentuk ("catatan ini jadikan tugas"). Empat tabel terpisah akan memaksa perpindahan data untuk operasi yang seharusnya satu `UPDATE`.
3. **Soft delete untuk data yang bisa dipulihkan, bukan akun.** Pengguna sering salah hapus item lewat chat, sehingga `deleted_at` menjadi jaring pengaman. Hapus akun tetap hard-delete agar identitas dan seluruh data benar-benar hilang.
4. **Setiap baris tahu asalnya.** Kolom `source_message_id` supaya pengguna bisa bertanya "ini dari mana?" dan satsy bisa menjawab.

## Skema

### users

```sql
CREATE TABLE users (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  google_sub        TEXT UNIQUE NOT NULL,                  -- subject id Google; kunci identitas
  email             TEXT NOT NULL,                         -- dari Google, terverifikasi
  display_name      TEXT,
  timezone          TEXT NOT NULL DEFAULT 'Asia/Jakarta',  -- IANA, dari browser saat daftar
  locale            TEXT NOT NULL DEFAULT 'id-ID',
  plan              TEXT NOT NULL DEFAULT 'free',          -- free | trial | pro | max
  plan_expires_at   TIMESTAMPTZ,
  storage_purge_at  TIMESTAMPTZ,             -- 7 hari setelah efektif Free
  storage_purge_warned_at TIMESTAMPTZ,
  storage_purge_final_warning_at TIMESTAMPTZ,
  energy_empty_told_at TIMESTAMPTZ,          -- terakhir diberi tahu penuh bahwa energy habis (SAT-1)
  trial_used_at     TIMESTAMPTZ,                           -- null = belum pernah trial
  primary_channel   TEXT NOT NULL DEFAULT 'telegram',      -- telegram | whatsapp
  onboarded_at      TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at        TIMESTAMPTZ
);
```

### channel_links

Satu pengguna bisa punya Telegram dan WhatsApp sekaligus. Tabel ini yang memetakan identitas kanal ke akun.

```sql
CREATE TABLE channel_links (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  channel           TEXT NOT NULL,          -- telegram | whatsapp
  channel_user_id   TEXT NOT NULL,          -- chat id TG, atau JID WA
  channel_username  TEXT,                   -- username publik Telegram
  wa_number_id      UUID REFERENCES wa_numbers(id),  -- nomor pool yang melayani
  verified_at       TIMESTAMPTZ,
  is_active         BOOLEAN NOT NULL DEFAULT true,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (channel, channel_user_id)
);
```

`UNIQUE (channel, channel_user_id)` mencegah dua akun mengklaim identitas kanal yang sama — sumber bug penautan yang paling umum.

### user_preferences

```sql
CREATE TABLE user_preferences (
  user_id                 UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  persona                 TEXT NOT NULL DEFAULT 'ramah',   -- lihat F09
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

### items

Tabel inti. Menyimpan pengingat, tugas, dan acara.

**Catatan tidak ada di sini.** Ia pindah ke `memories` dengan `kind = 'note'`, karena catatan tidak punya status, tenggat, atau jadwal — yang membedakan `items` dari `memories` persis itu: hal yang harus dikerjakan versus hal yang harus diingat ([F06 §2](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/features/F06-memori-dan-pencarian.md#2-dua-jenis-ingatan)). Menyimpannya di `items` berarti setiap kueri item harus mengecualikan satu jenis yang tidak pernah punya status.

```sql
CREATE TYPE item_kind   AS ENUM ('reminder', 'task', 'event');
CREATE TYPE item_status AS ENUM ('active', 'done', 'snoozed', 'cancelled', 'archived');

CREATE TABLE items (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind              item_kind NOT NULL,
  status            item_status NOT NULL DEFAULT 'active',

  title             TEXT NOT NULL,
  body              TEXT,

  due_at            TIMESTAMPTZ,           -- reminder, task, event
  ends_at           TIMESTAMPTZ,           -- event
  all_day           BOOLEAN NOT NULL DEFAULT false,
  recurrence        TEXT,                  -- RRULE RFC 5545, NULL kalau sekali jalan
  recurrence_until  TIMESTAMPTZ,

  priority          SMALLINT,              -- 1 tertinggi .. 4 terendah, NULL = tidak diset
  tags              TEXT[] NOT NULL DEFAULT '{}',

  group_id          UUID REFERENCES groups(id),   -- NULL = item pribadi (F13)

  lead_minutes      SMALLINT,                -- ancang-ancang sebelum due_at (F03 §4.4)
  snoozed_until     TIMESTAMPTZ,
  completed_at      TIMESTAMPTZ,

  -- asal-usul
  source_message_id UUID REFERENCES messages(id),
  created_by        TEXT NOT NULL DEFAULT 'ai',  -- ai | user | system
  confidence        REAL,                        -- keyakinan klasifikasi AI, 0..1

  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at        TIMESTAMPTZ
);

-- Indeks yang menopang scheduler. Tanpa ini, penjadwalan akan jadi
-- full scan begitu jumlah item naik.
CREATE INDEX idx_items_due       ON items (due_at)
  WHERE status = 'active' AND deleted_at IS NULL AND due_at IS NOT NULL;
CREATE INDEX idx_items_user_kind ON items (user_id, kind, status)
  WHERE deleted_at IS NULL;
CREATE INDEX idx_items_stale     ON items (user_id, updated_at)
  WHERE kind = 'task' AND status = 'active' AND deleted_at IS NULL;
```

Catatan tentang `recurrence`: memakai RRULE standar, bukan format sendiri. Godaan untuk membuat format sendiri ("tiap_senin") selalu berakhir dengan menulis ulang parser ketika pengguna minta "tiap Senin dan Kamis kecuali tanggal merah".

### attachments

```sql
CREATE TABLE attachments (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_id           UUID REFERENCES items(id) ON DELETE SET NULL,

  storage_key       TEXT,                   -- path objek di S3; NULL kalau file ditolak sebelum diunduh
  filename          TEXT NOT NULL,
  mime_type         TEXT NOT NULL,
  size_bytes        BIGINT NOT NULL DEFAULT 0,
  sha256            TEXT,                   -- deduplikasi; NULL selama belum ada yang diunduh
  duration_seconds  INTEGER,                -- audio saja; satuan tagihan STT

  extracted_text    TEXT,                   -- transkrip voice note, atau hasil OCR/parsing
  description       VARCHAR(500),           -- ringkasan vision untuk daftar/balasan, bukan instruksi
  detected_type     VARCHAR(32),            -- receipt|invoice|contract|...; petunjuk isi saja
  source_caption    TEXT,                   -- caption asli pengguna sebelum blok hasil ekstraksi ditambahkan
  extraction_status TEXT NOT NULL DEFAULT 'pending',  -- pending|done|failed|skipped
  extraction_error  TEXT,                   -- alasan ditolak: too_long|too_large|quota|unsupported|unavailable

  channel_media_id  TEXT,                   -- id file dari kanal asal; penanda idempotensi saat job diulang
  source_message_id UUID REFERENCES messages(id),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at        TIMESTAMPTZ
);

CREATE UNIQUE INDEX uq_attachments_user_sha ON attachments (user_id, sha256, source_message_id)
  WHERE sha256 IS NOT NULL AND deleted_at IS NULL;
CREATE INDEX idx_attachments_message ON attachments (source_message_id)
  WHERE deleted_at IS NULL;
```

Tautan yang dikirim pengguna juga disimpan di tabel ini: `mime_type` =
`text/uri-list`, `channel_media_id` = URL-nya, `storage_key` kosong karena tidak
ada berkas yang diunggah, dan `extracted_text` berisi judul serta deskripsi
halaman. Memberi tautan tabelnya sendiri berarti menulis ulang tiga hal yang
sudah ada di sini — penandaan selesai, penolakan, dan deduplikasi.

Satu baris per kedatangan, satu objek per hash. Mengirim file yang sama dua kali
tetap hanya sekali diunggah dan sekali dibaca — kedatangan kedua menyalin
`storage_key`, `extracted_text`, `description`, dan `detected_type` milik yang
pertama — tapi ia punya barisnya sendiri dengan `source_caption` dari kiriman
terbaru, bukan menimpa catatan kedatangan pertama.

Ketiga teks itu sengaja dipisahkan. `source_caption` adalah ucapan pengguna dan
bisa mengotorisasi tindakan; `extracted_text` serta `description` adalah data
hasil model dan tidak pernah menjadi izin membuat transaksi, item, catatan,
atau hasil PDF. Lampiran tanpa `source_caption` hanya disimpan dan dibaca.

File yang ditolak pun tetap dapat baris: terlalu panjang, kuota habis, atau
jenis yang belum bisa dibaca. Baris itulah satu-satunya jejak capture yang tidak
jadi apa-apa, dan [F02 §12](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/features/F02-smart-capture.md) menargetkan angkanya
nol — yang cuma bisa dihitung kalau tercatat.

### memories

Potongan pengetahuan yang bisa dicari secara semantik. Berbeda dari `items`: `items` adalah hal yang harus dikerjakan, `memories` adalah hal yang harus diingat.

```sql
CREATE TABLE memories (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,

  content           TEXT NOT NULL,
  summary           TEXT,                   -- versi pendek untuk dimasukkan ke prompt
  embedding         VECTOR(1024),

  kind              TEXT NOT NULL,          -- fact | preference | document_chunk | event_log
  importance        SMALLINT NOT NULL DEFAULT 3,   -- 1..5, memengaruhi peringkat & pemangkasan
  tags              TEXT[] NOT NULL DEFAULT '{}',

  source_item_id       UUID REFERENCES items(id) ON DELETE SET NULL,
  source_attachment_id UUID REFERENCES attachments(id) ON DELETE CASCADE,
  source_message_id    UUID REFERENCES messages(id),

  -- untuk peluruhan relevansi
  last_accessed_at  TIMESTAMPTZ,
  access_count      INTEGER NOT NULL DEFAULT 0,

  expires_at        TIMESTAMPTZ,            -- tidak dipakai untuk kuota paket; memori
                                            -- permanen di semua paket. Disisakan untuk
                                            -- memori yang memang berumur (mis. event_log)
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at        TIMESTAMPTZ
);

CREATE INDEX idx_memories_embedding ON memories
  USING hnsw (embedding vector_cosine_ops);
CREATE INDEX idx_memories_fts ON memories
  USING gin (to_tsvector('indonesian', content));
CREATE INDEX idx_memories_user ON memories (user_id, kind) WHERE deleted_at IS NULL;
```

Dua indeks pencarian karena [F06](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/features/F06-memori-dan-pencarian.md) memakai pencarian hybrid. Pencarian vektor saja gagal pada kata kunci literal seperti nomor invoice; full-text saja gagal pada parafrase.

`to_tsvector('indonesian', ...)` mengasumsikan konfigurasi teks bahasa Indonesia tersedia. Kalau tidak, `simple` masih bekerja untuk pencocokan literal.

### messages

Riwayat percakapan. Dipertahankan untuk konteks agent dan untuk menjawab "ini dari mana?".

```sql
CREATE TABLE messages (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  channel           TEXT NOT NULL,
  channel_message_id TEXT,

  direction         TEXT NOT NULL,          -- inbound | outbound
  role              TEXT NOT NULL,          -- user | assistant | system
  content           TEXT,
  media_refs        JSONB,

  -- hanya untuk pesan yang dikirim satsy sendiri
  proactive_kind    TEXT,                   -- due
  proactive_batch_id UUID,

  tokens_in         INTEGER,
  tokens_out        INTEGER,
  cache_read_tokens INTEGER,
  model             TEXT,
  cost_micro_usd    BIGINT,                 -- biaya dalam sepersejuta USD

  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_messages_user_time ON messages (user_id, created_at DESC);
CREATE INDEX idx_messages_proactive ON messages (proactive_kind, created_at)
  WHERE proactive_kind IS NOT NULL;
```

Kolom `cache_read_tokens` dan `cost_micro_usd` ada di sini, bukan di tabel telemetri terpisah, karena biaya per pengguna adalah metrik bisnis harian, bukan data analitik yang boleh telat.

### subscriptions & payments

Trial 7 hari **tidak** membuat baris di sini — tidak ada gateway dan tidak ada nominal. Trial hidup di `users.plan = 'trial'` dengan `users.plan_expires_at`; lihat [F01](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/features/F01-onboarding-dan-kanal.md#43-pemilihan-paket).

```sql
CREATE TABLE subscriptions (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  plan              TEXT NOT NULL,          -- pro_monthly | pro_yearly
                                            -- | max_monthly | max_yearly
  status            TEXT NOT NULL,          -- active | past_due | expired
  price_idr         INTEGER NOT NULL,       -- harga terkunci saat berlangganan
  current_period_start TIMESTAMPTZ NOT NULL,
  current_period_end   TIMESTAMPTZ NOT NULL,
  gateway           TEXT NOT NULL DEFAULT 'tripay',
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE payments (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subscription_id   UUID REFERENCES subscriptions(id),
  request_key       UUID NOT NULL,
  plan              TEXT NOT NULL,
  amount_idr        INTEGER NOT NULL,
  status            TEXT NOT NULL,          -- pending | paid | failed | expired | refunded
  method            TEXT NOT NULL DEFAULT 'qris',
  gateway_order_id  TEXT NOT NULL UNIQUE,
  gateway_reference TEXT UNIQUE,
  qr_url            TEXT,
  expires_at        TIMESTAMPTZ NOT NULL,
  paid_at           TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, request_key)
);
```

`price_idr` disimpan di baris langganan supaya promo peluncuran seumur hidup benar-benar bertahan saat harga daftar berubah.

### usage_counters

Menegakkan kuota paket dan batas wajar pakai tanpa menghitung ulang dari `messages` setiap saat.

```sql
CREATE TABLE usage_counters (
  user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  period_kind       TEXT NOT NULL,          -- day | month
  period            DATE NOT NULL,          -- awal periode di zona waktu pengguna:
                                            -- tanggal untuk day, tanggal 1 untuk month
  ai_turns          INTEGER NOT NULL DEFAULT 0,   -- month
  trial_ai_turns    INTEGER NOT NULL DEFAULT 0,   -- month
  reminders_created INTEGER NOT NULL DEFAULT 0,   -- day
  tasks_created     INTEGER NOT NULL DEFAULT 0,   -- day
  events_created    INTEGER NOT NULL DEFAULT 0,   -- month, bulan kalender
  stt_seconds       INTEGER NOT NULL DEFAULT 0,   -- month
  file_reads        INTEGER NOT NULL DEFAULT 0,   -- month
  captures          INTEGER NOT NULL DEFAULT 0,   -- month, analitik saja
  PRIMARY KEY (user_id, period_kind, period)
);
```

`period_kind` ada karena paketnya punya dua ritme: pengingat dan tugas dibatasi per hari, acara dan giliran AI per bulan ([F11](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/features/F11-langganan-dan-pembayaran.md#2-paket)). Menyimpannya di satu tabel dengan penanda periode lebih sederhana daripada dua tabel yang hampir identik, dan membuat penambahan kuota berperiode lain tidak menuntut migrasi tabel baru.

Batas periode dihitung di **zona waktu pengguna** (`users.timezone`), bukan UTC. Pengguna di WIB yang kuotanya pulih pukul 07.00 pagi akan menganggapnya rusak, dan dia benar. Zona waktu yang tidak dikenali jatuh ke UTC alih-alih melempar error — setelan yang rusak boleh membuat batas harinya meleset, tidak boleh membuat produknya berhenti.

`captures` tidak lagi menegakkan apa pun. Ia bertahan sebagai angka analitik; yang membatasi pembuatan sekarang adalah kuota per jenis di atas.

**Yang tidak ditaruh di sini: kuota berbentuk stok** — jumlah catatan dan pemakaian penyimpanan. Keduanya dihitung langsung dari tabel asalnya, karena counter untuk stok akan meleset setiap kali ada penghapusan. Pengguna yang menghapus catatan lalu tetap ditolak akan melaporkannya sebagai bug, dengan benar.

Tidak ada indeks baru yang diperlukan untuk itu: `idx_items_user_kind` dan `idx_memories_user` sama-sama sudah berbentuk `(user_id, kind) WHERE deleted_at IS NULL`, yang persis kueri hitungnya.

### financial_transactions, budgets & recurring bills (F15)

F15 menambahkan `financial_transactions`, `financial_budgets`,
`financial_budget_notifications`, `financial_bill_templates`, dan
`financial_bill_occurrences`. Semua tabel memiliki `user_id` dan repository
yang scoped. Transaksi memakai `type` `income | expense`, `amount_idr` integer
positif, `occurred_at`, `category`, `payment_source`, `status`
`confirmed | needs_review`, provenance snapshot, serta referensi asal yang
memakai composite foreign key dengan `user_id` yang sama.

Budget menyimpan `period_start`, `period_end`, `period_timezone`, kategori
opsional, dan limit. `financial_budget_notifications` memiliki unique key
`(budget_id, period, threshold)` untuk threshold 80 dan 100. Template tagihan
memakai RRULE di timezone pengguna; occurrence memiliki unique key
`(template_id, occurrence_key)` dan dapat menunjuk satu transaksi pembayaran.

Attachment berulang tetap boleh memiliki beberapa baris kedatangan, tetapi
transaksi keuangan memakai kunci deduplikasi kanonis `(user_id, sha256)` pada
tabel `financial_attachment_keys`, yang menunjuk transaksi pertama. Kedatangan
berikutnya merujuk kunci kanonis itu, sehingga retry atau pengiriman ulang file
tidak membuat transaksi kedua. `source_attachment_id` pada transaksi memakai
`ON DELETE SET NULL`; filename, hash, dan waktu capture disalin ke provenance
snapshot sebelum purge attachment.

Semua tabel F15 ikut `ON DELETE CASCADE` saat akun dihapus dan ikut ekspor data.

```sql
CREATE TABLE financial_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
  amount_idr INTEGER NOT NULL CHECK (amount_idr > 0),
  occurred_at TIMESTAMPTZ NOT NULL,
  occurred_timezone TEXT NOT NULL,
  merchant TEXT,
  description TEXT,
  category TEXT NOT NULL DEFAULT 'lainnya',
  payment_source TEXT,
  status TEXT NOT NULL CHECK (status IN ('confirmed', 'needs_review')),
  confidence REAL CHECK (confidence >= 0 AND confidence <= 1),
  source_message_id UUID,
  source_attachment_id UUID,
  provenance_snapshot JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  UNIQUE (id, user_id)
);

CREATE TABLE financial_attachment_keys (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sha256 TEXT NOT NULL,
  transaction_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, sha256),
  UNIQUE (transaction_id, user_id),
  FOREIGN KEY (transaction_id, user_id)
    REFERENCES financial_transactions(id, user_id) ON DELETE CASCADE
);

CREATE TABLE financial_budget_notifications (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  budget_id UUID NOT NULL,
  period DATE NOT NULL,
  threshold SMALLINT NOT NULL CHECK (threshold IN (80, 100)),
  sent_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (budget_id, period, threshold)
);
```

Budget, bill template, dan bill occurrence memakai pola ownership dan cascade
yang sama; `financial_bill_occurrences` memiliki `UNIQUE (template_id,
occurrence_key)` dan `transaction_id` nullable yang hanya dapat menunjuk satu
transaksi milik user yang sama. Indeks wajib: transaksi `(user_id,
occurred_at)`, transaksi `(user_id, category, occurred_at)`, dan notifikasi
`(user_id, period)`.

### wa_numbers

Pool nomor WhatsApp. Detail di [F12](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/features/F12-ketahanan-kanal-whatsapp.md).

```sql
CREATE TABLE wa_numbers (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone_number      TEXT NOT NULL UNIQUE,
  status            TEXT NOT NULL,          -- warming | active | degraded | banned | retired
  session_state     BYTEA,                  -- cadangan kredensial sesi, terenkripsi;
                                            -- state operasional dipegang WAHA
  assigned_users    INTEGER NOT NULL DEFAULT 0,
  projected_daily   INTEGER NOT NULL DEFAULT 0,   -- proyeksi pesan keluar/hari dari
                                                  -- pengguna yang ditugaskan; ini yang
                                                  -- membatasi penugasan, bukan jumlah kepala
  daily_sent        INTEGER NOT NULL DEFAULT 0,
  daily_limit       INTEGER NOT NULL DEFAULT 500,
  hourly_limit      INTEGER NOT NULL DEFAULT 40,
  block_rate        REAL,                          -- pemblokiran ÷ pesan terkirim, 7 hari
  reply_rate        REAL,                          -- dibalas ÷ terkirim, 7 hari
  warmup_started_at TIMESTAMPTZ,
  last_healthy_at   TIMESTAMPTZ,
  banned_at         TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

### audit_log

Diwajibkan oleh [06-privasi-keamanan-pdp.md](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/06-privasi-keamanan-pdp.md).

```sql
CREATE TABLE audit_log (
  id                BIGSERIAL PRIMARY KEY,
  user_id           UUID,
  actor             TEXT NOT NULL,          -- user | system | admin:<id>
  action            TEXT NOT NULL,          -- data_export | data_delete | admin_read | consent_change
  target            TEXT,
  metadata          JSONB,
  ip_address        INET,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

## Diagram relasi

```
users ─┬─< channel_links >── wa_numbers
       ├─── user_preferences (1:1)
       ├─< items ─┬─< attachments
       │          └─< memories
       ├─< messages ──< (referensi asal untuk items, attachments, memories)
       ├─< subscriptions ──< payments
       ├─< usage_counters
       ├─< audit_log
       └─< financial_transactions ──< financial_bill_occurrences
```

## Migrasi & retensi

- Migrasi dijalankan dengan alat berversi (Drizzle, Prisma Migrate, atau SQL polos berurutan). Tidak ada perubahan skema manual di produksi.
- **Tidak ada memori yang kedaluwarsa karena paket.** Batas paket adalah jumlah, bukan umur ([F06](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/features/F06-memori-dan-pencarian.md#apa-yang-dihitung-sebagai-kuota-catatan--memori)) — pengguna gratis punya 5 catatan permanen, bukan catatan tanpa batas yang hilang dalam 30 hari. Tidak ada pekerjaan pembersihan berkala untuk memori pengguna.
- `messages` dipangkas setelah 12 bulan kecuali yang jadi asal-usul item atau memori yang masih hidup.
- Penghapusan akun mengeksekusi `ON DELETE CASCADE` penuh plus penghapusan objek S3, dicatat di `audit_log`.
