# F05 — Kalender & Acara

Fase 2 · Versi 0.2 · 2026-09-07

## Status implementasi

- Tahap 1 selesai: OAuth Calendar terpisah dari login, refresh token terenkripsi,
  entitlement Pro/Max, status koneksi, dan disconnect.
- Tahap 2 selesai: initial sync, pagination, incremental `syncToken`, pemulihan
  otomatis dari token `410 Gone`, upsert idempotent, cancellation, all-day event,
  serta tombol sinkron manual di Pengaturan.
- Tahap 3 selesai: webhook tervalidasi, job sinkron idempotent, renewal channel
  sebelum kedaluwarsa, dan fallback sync tiap 15 menit.
- Tahap 4 selesai: izin tulis progresif, create/update/delete Satsy → Google,
  identitas event idempotent, aturan konflik berdasarkan asal event, dan enqueue
  segera setiap event lokal berubah.
- Tahap 5 selesai: deteksi interval bentrok untuk create/update, respons API dan
  tool chat membawa acara yang bertabrakan, dashboard memberi peringatan tanpa
  membatalkan penyimpanan, dan durasi default acara chat adalah satu jam.
- Tahap 6 selesai: acara dengan `lead_minutes` mendapat notifikasi sebelum
  mulai, perubahan jadwal mengganti job lama, penghapusan membatalkannya, dan
  editor acara menyediakan pengaturan ancang-ancang opsional.
- Tahap 7 selesai: bootstrap scheduler membangun ulang job mendatang dari
  database setelah Redis kehilangan data, dan job acara berulang berpindah ke
  occurrence berikutnya tanpa menggeser waktu dasar seri di Google. Retry tiap
  occurrence mendapat anggaran baru dan tidak dapat mengirim notifikasi terlalu
  awal jika pemindahan job sempat gagal.
- Inti F05 selesai. Berikutnya: uji end-to-end dengan akun Google sandbox serta
  metrik dan alert kegagalan sinkronisasi di lingkungan staging.

## 1. Masalah

Acara berbeda dari pengingat: ia punya durasi, sering melibatkan orang lain, dan hampir selalu sudah ada di kalender lain. Asisten perlu mengetahui isi Google Calendar agar jawaban tentang agenda lengkap dan tidak melewatkan acara.

Ini alasan fitur ini ada di fase 2 dan bukan fase 3: jawaban tentang agenda hanya sekuat data yang dimilikinya.

## 2. User story

> Sebagai **pengguna**, saya ingin **satsy tahu isi Google Calendar saya**, supaya **jawaban tentang agenda saya lengkap**.

> Sebagai **pengguna**, saya ingin **membuat acara lewat chat dan muncul di kalender saya**, supaya **saya tidak perlu memasukkannya dua kali**.

## 3. Cakupan

**Termasuk:** pembuatan acara lewat chat, sinkronisasi dua arah dengan Google Calendar, deteksi bentrok, pengingat sebelum acara.

**Tidak termasuk:** undangan ke peserta eksternal, pemesanan ruang, Outlook/Microsoft 365 (kecuali permintaan pengguna banyak), penjadwalan otomatis.

### Ketersediaan per paket

| Paket | Acara baru | Sinkron Google Calendar |
|-------|-----------|-------------------------|
| Gratis | 3 per bulan kalender | — |
| Trial · Pro | 10 per bulan kalender | ✓ |
| Max | tanpa batas | ✓ |

Kuota dihitung per **bulan kalender di zona waktu pengguna**, bukan per 30 hari berjalan. Bedanya terasa: kuota yang pulih "tanggal 1" bisa dijelaskan dalam satu kalimat, kuota yang pulih 30 hari setelah acara pertama tidak bisa dijelaskan sama sekali.

Yang dihitung adalah **acara yang dibuat pengguna**, bukan acara yang ditarik dari Google Calendar. Pengguna Pro dengan 200 acara Google tidak boleh dianggap melewati kuota 10 — ia tidak membuat 200 acara, ia menghubungkan kalendernya. Menghitungnya akan membuat sinkronisasi, yang justru fitur berbayar, langsung menghanguskan kuota berbayar.

Sinkron Google Calendar dimatikan di paket gratis. Batas 3 acara/bulan membuat sinkronisasi hampir tidak berguna di sana, dan biaya polling serta webhook per akun tetap berjalan apakah akunnya membayar atau tidak.

Memoris mengiklankan "online meeting tanpa batas dengan undangan otomatis". Fitur itu sengaja tidak ditiru — ia mengarah ke wilayah kolaborasi tim yang sudah dinyatakan di luar cakupan ([01](../01-spesifikasi-produk.md#7-cakupan-fitur)).

## 4. Sinkronisasi Google Calendar

| Arah | Perilaku |
|------|----------|
| Google → satsy | Tarik acara 30 hari ke depan. Simpan sebagai `items` dengan `kind = 'event'` dan penanda sumber eksternal. |
| satsy → Google | Acara yang dibuat lewat chat didorong ke kalender utama pengguna. |
| Perubahan di Google | Webhook push notification; fallback polling tiap 15 menit. |
| Perubahan di satsy | Didorong segera. |

Konflik diselesaikan dengan aturan **Google menang** untuk acara yang berasal dari Google, dan **satsy menang** untuk acara yang dibuatnya sendiri. Aturan yang lebih pintar dari itu akan menghasilkan bug yang sulit dijelaskan ke pengguna.

Metadata grant dan cursor tidak disimpan di `items`. Ia dipisah supaya token
tidak pernah ikut ke jalur query agenda, dan supaya provider lain bisa masuk
tanpa menambah kolom baru lagi:

```sql
CREATE TABLE calendar_connections (
  user_id                 UUID NOT NULL REFERENCES users(id),
  provider                TEXT NOT NULL,
  encrypted_refresh_token TEXT NOT NULL,
  sync_token              TEXT,
  status                  TEXT NOT NULL,
  last_synced_at          TIMESTAMPTZ,
  UNIQUE (user_id, provider)
);

CREATE TABLE calendar_event_links (
  user_id           UUID NOT NULL REFERENCES users(id),
  connection_id     UUID NOT NULL REFERENCES calendar_connections(id),
  item_id           UUID NOT NULL UNIQUE REFERENCES items(id),
  external_event_id TEXT NOT NULL,
  external_etag     TEXT,
  origin            TEXT NOT NULL,
  UNIQUE (connection_id, external_event_id)
);
```

Indeks unik itu yang mencegah masalah paling umum di sinkronisasi kalender: acara yang sama tergandakan setiap kali sinkronisasi berjalan.

## 5. Izin

Google Calendar meminta izin OAuth yang luas, dan pengguna yang peduli privasi akan ragu. Alur perizinan harus menjelaskan dengan spesifik:

```
satsy: Buat baca kalender kamu, aku butuh izin dari Google.

       Yang aku akses: judul acara, waktu, dan lokasi.
       Yang aku simpan: cuma itu, buat menjawab pertanyaan tentang agenda.
       Yang nggak aku lakukan: undang orang, hapus acara, atau baca
       kalender orang lain.

       Bisa dicabut kapan aja dari akun Google kamu atau dari sini.

       [ Hubungkan Google Calendar ]
```

Scope diminta seminimal mungkin. Kalau `calendar.readonly` cukup untuk sebagian besar nilai, mulai dari sana dan minta izin tulis hanya ketika pengguna pertama kali membuat acara lewat chat.

## 6. Kriteria penerimaan

```gherkin
Skenario: Acara Google muncul saat agenda ditanyakan
  Diberikan pengguna sudah menghubungkan Google Calendar
  Dan ada acara "Meeting tim" pukul 10:00 hari ini di Google
  Ketika pengguna bertanya tentang agenda hari ini
  Maka acara itu muncul dalam jawaban

Skenario: Acara dari chat masuk ke Google
  Diberikan pengguna sudah memberi izin tulis
  Ketika dia mengirim "meeting sama Budi kamis jam 2 di kantor"
  Maka acara dibuat di satsy dan didorong ke Google Calendar
  Dan external_id terisi

Skenario: Sinkronisasi tidak menggandakan acara
  Diberikan acara sudah tersinkron dari Google
  Ketika sinkronisasi berjalan lagi
  Maka tidak ada item duplikat yang dibuat
  Dan indeks unik external_id yang mencegahnya

Skenario: Bentrok dideteksi
  Diberikan sudah ada acara pukul 14:00–15:00
  Ketika pengguna membuat acara lain pukul 14:30
  Maka satsy menyebutkan bentroknya dan tetap membuat acaranya

Skenario: Pencabutan izin ditangani
  Diberikan pengguna mencabut izin dari akun Google
  Ketika sinkronisasi berikutnya gagal dengan kesalahan otorisasi
  Maka satsy berhenti mencoba, memberi tahu pengguna satu kali
  Dan acara yang sudah tersimpan tetap ada
```

## 7. Edge case

| Kasus | Penanganan |
|-------|------------|
| Acara berulang di Google | Tarik kemunculan yang jatuh dalam 30 hari, bukan aturannya |
| Acara sepanjang hari | `all_day = true`; jangan tampilkan jam di agenda |
| Acara di kalender selain utama | Fase 2 hanya kalender utama; pilihan kalender masuk backlog |
| Token OAuth kedaluwarsa | Refresh otomatis; kalau gagal, minta hubungkan ulang sekali |
| Zona waktu acara berbeda dari pengguna | Tampilkan dalam waktu pengguna, sebutkan zona aslinya kalau berbeda |
| Ratusan acara per hari (kalender bersama) | Batasi tampilan agenda; jangan tarik kalender bersama secara default |
| Pengguna gratis mencapai 3 acara di tanggal 4 | Tolak pembuatan keempat, sebutkan bahwa kuota pulih tanggal 1, tawarkan upgrade sekali — bukan di setiap penolakan berikutnya |
| Pengguna Pro turun ke gratis dengan 40 acara mendatang | Seluruh acara tetap ada dan tetap mengirim pengingat; hanya pembuatan baru yang dibatasi. Sinkron Google dihentikan, dan acara yang sudah tertarik tidak dihapus |

## 8. Metrik

| Metrik | Target |
|--------|--------|
| Pengguna Pro dan Max yang menghubungkan Google Calendar | ≥ 40% |
| Kegagalan sinkronisasi | < 1% |
| Keterlambatan sinkronisasi | p95 < 5 menit |
| Kelengkapan agenda (acara yang seharusnya muncul dan muncul) | ≥ 98% |

## 9. Ketergantungan

Google Calendar API, OAuth, tool `get_agenda` dan dashboard sebagai konsumen utama.
