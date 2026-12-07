# WAHA — kanal WhatsApp

[WAHA](https://waha.devlike.pro/) membungkus otomasi WhatsApp Web di balik REST
API dan webhook. Ia memegang koneksi WebSocket per nomor, jadi ia proses
stateful berumur panjang — tidak bisa serverless, tidak bisa di-scale tanpa
sharding per nomor. Latar belakang dan konsekuensinya ada di
[F12](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/features/F12-ketahanan-kanal-whatsapp.md).

## Jalankan

```bash
cp .env.example .env      # isi WAHA_API_KEY dan WAHA_DASHBOARD_PASSWORD
docker compose up -d
```

| Alamat | Isi | Masuk pakai |
|--------|-----|-------------|
| `http://localhost:3200/dashboard` | Dashboard: sesi, QR, status | `WAHA_DASHBOARD_USERNAME` / `WAHA_DASHBOARD_PASSWORD` |
| `http://localhost:3200/` | Swagger UI | pasangan yang sama |
| `http://localhost:3200/health` | Health check | header `X-Api-Key` |

Port 3200 di host karena 3000 dipakai dev server Next.js dan 3100 dipakai API.

Semuanya tertutup: tanpa kredensial jawabannya 401. WAHA memegang sesi WhatsApp
yang hidup, jadi instance tanpa autentikasi adalah relay terbuka untuk nomor
orang. Setiap permintaan API butuh header `X-Api-Key`:

```bash
curl -s http://localhost:3200/api/sessions -H "X-Api-Key: $WAHA_API_KEY"
```

## Memulai sesi

Gunakan sesi `default`. Buka dashboard dan pindai QR dari menu WhatsApp →
Perangkat tertaut. Status sesi harus `WORKING` sebelum akun bisa ditautkan.

Backend menemukan nomor dari sesi WAHA setelah QR berhasil dipindai. Tidak
perlu mengisi `WHATSAPP_POOL_NUMBER` jika memakai satu sesi ini; nilai tersebut
masih bisa diisi untuk override nomor pengirim.

## Konektor aplikasi

`projects/api/.env`:

```dotenv
WAHA_URL=http://localhost:3200
WAHA_API_KEY=<sama dengan projects/waha/.env>
WAHA_SESSION=default
WAHA_HOOK_HMAC_KEY=<sama dengan projects/waha/.env>
GATEWAY_PORT=3101
GATEWAY_HOST=0.0.0.0
```

`projects/waha/.env`:

```dotenv
WAHA_HOOK_URL=http://host.docker.internal:3101/webhooks/waha
WAHA_HOOK_EVENTS=message
WAHA_HOOK_HMAC_KEY=<secret yang sama dengan backend>
```

Terapkan konfigurasi WAHA dengan `docker compose up -d`, lalu jalankan proses
aplikasi dari `projects/api` dengan `npm run dev` (API, gateway, agent, ingest,
dan scheduler). Gateway memiliki listener internal di port 3101; batasi akses
port ini ke jaringan internal WAHA. Untuk Linux, sediakan pemetaan
`host.docker.internal` ke host atau gunakan alamat internal gateway.

Di aplikasi, pilih **Pengaturan → Kanal aktif → Hubungkan WhatsApp**, buka chat,
lalu kirim kode yang sudah terisi. Verifikasi kode mengaktifkan WhatsApp dan
menonaktifkan jalur Telegram. WhatsApp mengikuti akses paket Pro/Max/trial yang
sudah berlaku di produk. Untuk beralih kembali, pilih Telegram di pengaturan
kanal aktif dan simpan.

Hanya satu kanal aktif per akun, disimpan pada `users.primary_channel`. Tautan
lain tetap tersimpan agar dapat dipilih kembali, tetapi tidak memproses chat
atau menerima pengingat. Jika kanal aktif gagal, job gagal untuk dicoba lagi;
tidak ada pengiriman otomatis lewat kanal lainnya. Worker memeriksa ulang
pilihan sebelum memproses dan mengirim balasan yang mengantre.

Rollback lokal: kembalikan pilihan kanal akun ke Telegram, kosongkan
`WAHA_API_KEY` di backend untuk mematikan listener WAHA setelah gateway
restart, dan kosongkan `WAHA_HOOK_URL` sebelum menjalankan ulang compose.
Volume sesi tidak perlu dihapus.

## Engine

`NOWEB`, sesuai [F12 §3.2](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/features/F12-ketahanan-kanal-whatsapp.md#32-pemilihan-engine).
Engine berbasis browser (`WEBJS`, `WPP`) menjalankan satu Chromium per sesi —
untuk pool nomor itu berarti puluhan Chromium di satu host, dan rasio sesi per
server jatuh drastis. `NOWEB` tidak memakai browser sama sekali.

`GOWS` lebih efisien lagi dan merupakan arah pengembangan WAHA, tapi lebih baru.
Rencananya diukur di beta dengan beban nyata sebelum diputuskan.

Image mengikuti arsitektur mesin: `devlikeapro/waha:noweb-arm` di Apple
Silicon, `devlikeapro/waha:noweb` di x86. Diatur lewat `WAHA_IMAGE`.

## Core sekarang, Plus sebelum beta

Yang berjalan di sini **WAHA Core**, dan sejak rilis **2026.6.1** itu sudah
mencakup semuanya: sesi tak terbatas, kirim media, dan penyimpanan sesi ke
PostgreSQL atau MongoDB. Gratis, open source, tanpa image terpisah
([F12 §3.1](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/features/F12-ketahanan-kanal-whatsapp.md#31-edisi-yang-dibutuhkan)).

Tidak ada yang perlu dibeli. Tier Community $5/bulan ada sebagai dukungan
sukarela dan tidak memberi fitur tambahan. Image `devlikeapro/waha-plus` masih
diterbitkan sementara supaya pemasangan lama tidak rusak, tapi menuntut login
Docker dan tidak perlu dipakai untuk pemasangan baru.

Yang mengekang jumlah nomor sekarang adalah **memori**, bukan lisensi: satu
sesi NOWEB terukur ~324 MB di beta.

Ketentuan tier WAHA sudah berubah dua kali — terima media pindah ke Core pada
rilis 2024.10, lalu seluruh fitur Plus pindah ke Core pada 2026.6.1. Verifikasi
di halaman resmi sebelum mengambil keputusan arsitektur, jangan pakai catatan
ini sebagai kebenaran final.

## State sesi: volume sekarang, PostgreSQL berikutnya

Sekarang sesi tersimpan di volume Docker `satsy-waha-sessions`. Itu mengikat
sesi ke satu host: kalau host mati, sesi hilang dan nomornya harus dipindai QR
ulang — selain merepotkan, itu juga terlihat mencurigakan bagi Meta kalau
sering terjadi.

Isi `WAHA_SESSIONS_POSTGRESQL_URL` supaya state pindah ke
PostgreSQL dan kontainer bisa berpindah host tanpa memindai ulang
([F12 §7](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/features/F12-ketahanan-kanal-whatsapp.md#penyimpanan-state-sesi)).
Dari dalam Docker di macOS, database lokal ada di
`host.docker.internal:5433`.

Kolom `wa_numbers.session_state` di [03-model-data.md](../../docs/03-model-data.md)
tetap ada untuk metadata dan cadangan terenkripsi yang dikelola satsy sendiri;
state operasionalnya dipegang WAHA.

## Webhook

Gateway menerima `POST /webhooks/waha`. Header `X-Webhook-Hmac` diverifikasi
sebagai HMAC SHA-512 atas body asli, sesuai [dokumentasi WAHA](https://waha.devlike.pro/docs/how-to/events/#hmac-authentication).
Permintaan tanpa tanda tangan valid ditolak. Event kemudian disimpan ke antrean
BullMQ `waha-inbox` sebelum mendapat respons 202; kegagalan antrean mendapat
503 agar WAHA dapat mengirim ulang. Job ID berasal dari sesi/chat/message ID,
sehingga `message` dan `message.any` tidak menggandakan pemrosesan. Job selesai
disimpan satu hari; inbox percakapan juga memiliki deduplikasi database.

Pesan sendiri, grup, broadcast, dan sesi lain diabaikan. Unduhan media hanya
menggunakan origin WAHA yang dikonfigurasi, dibatasi 25 MB, dan menolak redirect.
Konektor mendukung pesan teks, file keluar, indikator mengetik, serta media
masuk untuk pipeline ingest. Tombol aksi dikirim sebagai perintah teks yang
bisa disalin ke chat agar tidak bergantung pada dukungan tombol tiap engine.

Hasil kirim WAHA dicatat di Redis selama 30 hari agar restart worker tidak
mengirim ulang pesan yang sudah diterima provider. Respons NOWEB (`key.id`),
WEBJS (`id._serialized`), dan ID string dinormalisasi. Respons HTTP sukses
tanpa ID yang dikenali dicatat tanpa ID, tidak diulang. Masih ada celah crash
antara provider menerima pesan dan receipt tersimpan; ini bukan jaminan
exactly-once. Pemilihan satu kanal tidak memakai fallback lintas provider.

## Yang tetap jadi tanggung jawab kode satsy

WAHA mengambil alih siklus hidup sesi, pemindaian QR, sambung ulang, dan unduh
media. Yang **tidak** diambil alih: kebijakan perilaku — jeda antar pesan,
batas harian per nomor, jam tenang, ledakan pagi. WAHA tidak tahu apa-apa
tentang aturan di [F12 §6](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/features/F12-ketahanan-kanal-whatsapp.md#6-perilaku-yang-mengurangi-risiko-pemblokiran)
dan tidak akan menghentikanmu melanggarnya.

## Risiko yang disadari

Jalur ini melanggar Ketentuan Layanan Meta, dan itu keputusan yang sudah
dikunci di [01 §6](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/01-spesifikasi-produk.md#6-keputusan-yang-sudah-dikunci).
WAHA adalah lapisan kemudahan operasional, **bukan** pengurangan risiko: nomor
bisa diblokir tanpa peringatan, dan risikonya adalah fungsi dari perilaku
sistem, bukan dari pustaka yang dipakai.

## Browser langsung menampilkan 401

Image lokal mengirim challenge `Basic` tanpa `realm`. Compose memasang
`patches/basicAuth.js` untuk melengkapi header menjadi
`Basic realm="satsy-waha"`, dengan pemeriksaan password yang sama.
Setelah upgrade image, periksa apakah patch masih dibutuhkan. Untuk rollback,
hapus mount patch dari compose lalu jalankan `docker compose up -d`.

Buka `http://127.0.0.1:3200/dashboard/` di tab browser langsung jika tab
localhost masih menyimpan login yang gagal. Username dan password berasal dari
`WAHA_DASHBOARD_USERNAME` dan `WAHA_DASHBOARD_PASSWORD` di `.env`.
