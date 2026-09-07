# WAHA — kanal WhatsApp

[WAHA](https://waha.devlike.pro/) membungkus otomasi WhatsApp Web di balik REST
API dan webhook. Ia memegang koneksi WebSocket per nomor, jadi ia proses
stateful berumur panjang — tidak bisa serverless, tidak bisa di-scale tanpa
sharding per nomor. Latar belakang dan konsekuensinya ada di
[F12](../../docs/features/F12-ketahanan-kanal-whatsapp.md).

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

Belum ada sesi yang dibuat — membuatnya berarti menyambung ke server WhatsApp,
dan itu langkah yang layak diambil sadar, bukan sebagai efek samping instalasi.
Saat sudah punya nomor: buka dashboard, buat sesi, pindai QR dari HP yang
memegang nomor itu.

## Engine

`NOWEB`, sesuai [F12 §3.2](../../docs/features/F12-ketahanan-kanal-whatsapp.md#32-pemilihan-engine).
Engine berbasis browser (`WEBJS`, `WPP`) menjalankan satu Chromium per sesi —
untuk pool nomor itu berarti puluhan Chromium di satu host, dan rasio sesi per
server jatuh drastis. `NOWEB` tidak memakai browser sama sekali.

`GOWS` lebih efisien lagi dan merupakan arah pengembangan WAHA, tapi lebih baru.
Rencananya diukur di beta dengan beban nyata sebelum diputuskan.

Image mengikuti arsitektur mesin: `devlikeapro/waha:noweb-arm` di Apple
Silicon, `devlikeapro/waha:noweb` di x86. Diatur lewat `WAHA_IMAGE`.

## Core sekarang, Plus sebelum beta

Yang berjalan di sini **WAHA Core** — gratis, tapi **satu sesi saja, dan tidak
bisa mengirim media.** Itu cukup untuk membangun adapter dan menguji alur
penautan dengan satu nomor, dan tidak cukup untuk produk.

satsy butuh **Plus**, karena dua hal yang mengikat
([F12 §3.1](../../docs/features/F12-ketahanan-kanal-whatsapp.md#31-edisi-yang-dibutuhkan)):

1. **Pool nomor mustahil di Core.** Seluruh strategi ketahanan F12 bertumpu
   pada beberapa nomor; Core dibatasi satu sesi.
2. **satsy perlu mengirim media** — gambar QRIS saat pembayaran (F11) dan
   dokumen yang dikembalikan dari Manajemen File (F07).

Penyimpanan sesi ke PostgreSQL juga hanya ada di Plus.

Pindah ke Plus:

```bash
# 1. Ambil image dan perintah login dari https://portal.devlike.pro/docker-image
# 2. Ganti WAHA_IMAGE di .env dengan image Plus
# 3. docker compose up -d
```

Ketentuan tier WAHA pernah berubah — fitur terima media pindah dari Plus ke
Core pada rilis 2024.10. Verifikasi batasan tier di halaman resmi saat
berlangganan, jangan pakai catatan ini sebagai kebenaran final.

## State sesi: volume sekarang, PostgreSQL nanti

Sekarang sesi tersimpan di volume Docker `satsy-waha-sessions`. Itu mengikat
sesi ke satu host: kalau host mati, sesi hilang dan nomornya harus dipindai QR
ulang — selain merepotkan, itu juga terlihat mencurigakan bagi Meta kalau
sering terjadi.

Dengan Plus, isi `WAHA_SESSIONS_POSTGRESQL_URL` supaya state pindah ke
PostgreSQL dan kontainer bisa berpindah host tanpa memindai ulang
([F12 §7](../../docs/features/F12-ketahanan-kanal-whatsapp.md#penyimpanan-state-sesi)).
Dari dalam Docker di macOS, database lokal ada di
`host.docker.internal:5433`.

Kolom `wa_numbers.session_state` di [03-model-data.md](../../docs/03-model-data.md)
tetap ada untuk metadata dan cadangan terenkripsi yang dikelola satsy sendiri;
state operasionalnya dipegang WAHA.

## Webhook

`WAHA_HOOK_URL` sengaja kosong. Channel gateway belum ada, dan WAHA mengulang
webhook yang gagal — mengarahkannya ke rute yang menjawab 404 hanya
menghasilkan kebisingan. Isi setelah gateway berdiri.

Saat diisi, endpoint penerimanya wajib
([F12 §7](../../docs/features/F12-ketahanan-kanal-whatsapp.md#keamanan-endpoint-webhook)):

- hanya menerima koneksi dari jaringan internal, bukan internet publik
- memverifikasi HMAC dari `WAHA_HOOK_HMAC_KEY` sebelum membaca isi body
- idempoten terhadap pengiriman ganda
- membalas cepat lalu memproses asinkron — jangan panggil AI di dalam handler

## Yang tetap jadi tanggung jawab kode satsy

WAHA mengambil alih siklus hidup sesi, pemindaian QR, sambung ulang, dan unduh
media. Yang **tidak** diambil alih: kebijakan perilaku — jeda antar pesan,
batas harian per nomor, jam tenang, ledakan pagi. WAHA tidak tahu apa-apa
tentang aturan di [F12 §6](../../docs/features/F12-ketahanan-kanal-whatsapp.md#6-perilaku-yang-mengurangi-risiko-pemblokiran)
dan tidak akan menghentikanmu melanggarnya.

## Risiko yang disadari

Jalur ini melanggar Ketentuan Layanan Meta, dan itu keputusan yang sudah
dikunci di [01 §6](../../docs/01-spesifikasi-produk.md#6-keputusan-yang-sudah-dikunci).
WAHA adalah lapisan kemudahan operasional, **bukan** pengurangan risiko: nomor
bisa diblokir tanpa peringatan, dan risikonya adalah fungsi dari perilaku
sistem, bukan dari pustaka yang dipakai.
