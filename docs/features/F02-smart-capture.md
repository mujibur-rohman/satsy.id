# F02 — Smart Capture

Fase 1 · Versi 0.2 · 2026-09-07

**Ini pintu masuk produknya.** Kalau fitur ini terasa ajaib di menit pertama, pengguna bertahan. Kalau salah klasifikasi dua kali berturut-turut, pengguna pergi dan tidak kembali.

## 1. Masalah

Setiap aplikasi produktivitas menuntut pengguna menerjemahkan pikirannya ke dalam struktur aplikasi: pilih kategori, isi judul, set tanggal, pilih prioritas. Terjemahan itu adalah pekerjaan, dan pekerjaan itu yang membuat aplikasi ditinggalkan setelah dua minggu.

Smart Capture membalik arahnya. Pengguna mengirim apa yang ada di kepalanya, dengan bentuk apa pun, dan satsy yang menerjemahkan.

## 2. User story

> Sebagai **orang yang sedang buru-buru**, saya ingin **melempar satu kalimat berantakan ke chat**, supaya **saya bisa lanjut kerja tanpa memikirkan di mana harus menyimpannya**.

> Sebagai **orang yang baru menerima tagihan lewat email**, saya ingin **forward screenshot-nya ke satsy**, supaya **jatuh temponya tercatat tanpa saya perlu membaca dan mengetik ulang**.

> Sebagai **orang yang sedang menyetir**, saya ingin **mengirim voice note**, supaya **ide saya tidak hilang di perjalanan**.

## 3. Cakupan

**Termasuk:** klasifikasi otomatis teks, voice note, gambar, PDF, dan link menjadi salah satu dari lima jenis item; ekstraksi waktu dari bahasa Indonesia sehari-hari; koreksi satu ketuk; capture batch dari satu pesan panjang.

**Tidak termasuk:** import dari aplikasi lain, integrasi email otomatis, sinkronisasi kalender (fase 2).

## 4. Jenis input dan penanganannya

| Input | Diproses oleh | Menghasilkan |
|-------|---------------|--------------|
| Teks | Agent langsung | Item + memori |
| Voice note | STT → Agent | Item + memori + transkrip |
| Foto struk/tagihan | Vision → Agent | Item (jatuh tempo) + lampiran + memori dari teks terekstrak |
| Foto papan tulis, catatan tulis tangan | Vision → Agent | Catatan + lampiran |
| Screenshot chat | Vision → Agent | Catatan atau tugas + lampiran |
| PDF | Document block → Agent | Lampiran + memori berpotongan |
| Link | Ambil metadata → Agent | Catatan + memori |

### Ketersediaan per paket

Tidak semua jalur di tabel itu terbuka di semua paket ([F11](F11-langganan-dan-pembayaran.md#2-paket)):

| Jenis input | Gratis | Pro · Max |
|-------------|--------|-----------|
| Teks | ✓ | ✓ |
| Link | ✓ | ✓ |
| Voice note | — | ✓ |
| Foto, PDF, dokumen | — | ✓ |

Paket gratis hanya menerima teks dan link, dan **penolakan terjadi sebelum media diunduh dari kanal** — bukan setelah. Setiap jalur non-teks membawa biaya yang tidak dibayar siapa pun di paket gratis: STT untuk voice, giliran model multimodal untuk foto dan PDF, ditambah penyimpanan dan embedding ([F07](F07-manajemen-file.md#penyimpanan)).

Penolakan harus menyebut **apa yang barusan dikirim**, bukan menampilkan aturan umum. "Voice note cuma ada di Pro" bekerja; "fitur ini tidak tersedia di paket Anda" adalah cara memberi tahu orang bahwa produknya tidak peduli.

> **Belum dibangun:** meredam penolakan jadi sekali per jenis input per hari. Sekarang setiap foto yang dikirim pengguna gratis dijawab dengan penolakan yang sama, dan orang yang mengirim lima foto berturut-turut diberi tahu lima kali. Itu terbaca seperti dimarahi. Perbaikannya butuh catatan "sudah pernah diberi tahu" yang belum ada di kode; sampai itu dibangun, ini adalah kekasaran yang diketahui, bukan perilaku yang dirancang.

## 5. Aturan klasifikasi

Model memutuskan `kind` dengan panduan ini di system prompt:

| Jenis | Kapan dipilih | Contoh |
|-------|---------------|--------|
| `reminder` | Ada waktu spesifik dan tindakannya sekali jalan | "ingetin bayar listrik tanggal 20" |
| `task` | Ada tindakan yang harus dikerjakan, waktunya tidak spesifik atau berdurasi | "harus revisi proposal klien A" |
| `event` | Ada waktu mulai dan melibatkan kehadiran | "meeting sama Budi Kamis jam 2 di kantor" |
| `note` | Informasi untuk diingat, tidak ada tindakan | "password wifi kantor: xxx" |

**Aturan tie-break yang eksplisit,** karena inilah tempat klasifikasi paling sering salah:

- Ada waktu + kata kerja tindakan → `reminder`, bukan `event`
- Ada waktu + nama orang lain + tempat → `event`
- Tidak ada waktu + kata kerja tindakan → `task`
- Ragu antara `note` dan `task` → pilih `task`. Tugas yang ternyata cuma catatan tidak merugikan; catatan yang seharusnya tugas berarti pengguna melewatkan sesuatu.

## 6. Ekstraksi waktu bahasa Indonesia

Ini bagian yang paling banyak menimbulkan bug, dan paling menentukan apakah produk terasa pintar.

| Ungkapan | Tafsir |
|----------|--------|
| "besok" | Hari berikutnya, jam default 09:00 |
| "besok pagi" | Hari berikutnya, 07:00 |
| "besok siang" | Hari berikutnya, 12:00 |
| "besok sore" | Hari berikutnya, 16:00 |
| "besok malam" | Hari berikutnya, 19:00 |
| "lusa" | Dua hari lagi |
| "nanti" | Hari ini, 3 jam dari sekarang |
| "minggu depan" | Senin minggu berikutnya, 09:00 |
| "abis magrib" | Hari ini, 18:30 |
| "abis subuh" | Besok, 05:30 |
| "tanggal 20" | Tanggal 20 bulan ini kalau belum lewat, kalau sudah lewat bulan depan |
| "Sabtu besok" | Sabtu berikutnya setelah hari ini, bukan besok |
| "tiap senin" | RRULE `FREQ=WEEKLY;BYDAY=MO` |
| "tiap awal bulan" | RRULE `FREQ=MONTHLY;BYMONTHDAY=1` |
| "2 jam lagi" | Waktu sekarang + 2 jam |
| "jam 3" | Hari ini 15:00 kalau belum lewat, kalau sudah lewat besok 15:00 |

Aturan yang berlaku umum:
- Jam kosong (tanpa "pagi/siang/sore/malam") ditafsirkan sebagai jam yang paling masuk akal untuk manusia bangun — "jam 3" berarti 15:00, bukan 03:00.
- Waktu yang jatuh di masa lalu digeser ke kemunculan berikutnya, tidak pernah dibuat di masa lalu.
- Waktu sekarang diberikan ke model di **pesan terakhir**, bukan di system prompt, demi caching. Lihat [04](../04-desain-ai-agent.md#3-struktur-prompt--caching).
- Model tidak menghitung tanggal untuk nama hari. Pesan terakhir memuat kalender 14 hari, dan model mengisi `due_weekday` dengan hari yang disebut pengguna (`null` kalau tidak ada). Kalau hari di `due_at` berbeda, kode menggeser `due_at` dan `ends_at` ke hari itu yang terdekat dan belum lewat sebelum `create_item` atau `update_item` dijalankan. Jam dan durasi tetap. Catatan yang hanya mengulang tanggal salah dikosongkan. Item berulang mengikuti RRULE. Kode: `weekday-date.ts`.

Semua baris di tabel ini harus jadi kasus uji. Ini aset regresi yang harus tumbuh dari kesalahan nyata di beta.

## 7. Bentuk balasan

Balasan capture punya tiga bagian tetap: **apa yang dibuat, kapan, dan cara mengoreksi.**

```
satsy: Oke, tagihan Indihome Rp385.000 jatuh tempo 20 September.
       Aku ingetin tanggal 18 jam 9 pagi.

       [ Ganti waktu ]  [ Bukan ini ]
```

Aturan yang mengikat:

1. **Selalu tampilkan interpretasi waktu dalam bahasa manusia.** "20 September" bukan "2026-09-20". Pengguna hanya bisa mengoreksi apa yang bisa mereka baca.
2. **Selalu sediakan jalan koreksi satu ketuk.** Di WhatsApp yang tidak punya tombol, ini jadi baris "Balas 1 buat ganti waktu, 2 kalau salah."
3. **Jangan minta konfirmasi sebelum bertindak.** Item sudah dibuat sebelum balasan dikirim.
4. **Satu pesan, satu hasil.** Kalau satu pesan pengguna menghasilkan tiga item, tampilkan ketiganya dalam satu balasan ringkas — bukan tiga pesan terpisah.

## 8. Penanganan ketidakpastian

Model mengembalikan `confidence` bersama hasil klasifikasi. Tiga tingkat perlakuan:

| Keyakinan | Perlakuan |
|-----------|-----------|
| ≥ 0,8 | Buat item, konfirmasi, tawarkan koreksi. Jalur normal. |
| 0,5 – 0,8 | Buat item dengan tafsir paling mungkin, tapi tampilkan alternatifnya: "Aku catat ini sebagai tugas. Kalau maksudnya pengingat dengan waktu tertentu, bilang aja." |
| < 0,5 | Simpan sebagai `note` dulu supaya tidak hilang, lalu ajukan **satu** pertanyaan klarifikasi. |

Yang tidak boleh terjadi: pesan pengguna hilang tanpa jadi apa pun. Bahkan pada keyakinan terendah, sesuatu harus tersimpan.

## 9. Kriteria penerimaan

```gherkin
Skenario: Kalimat berantakan jadi pengingat
  Diberikan pengguna dengan zona waktu Asia/Jakarta
  Ketika dia mengirim "eh ingetin dong besok pagi telpon dokter gigi"
  Maka satsy membuat item kind=reminder
  Dan due_at bernilai hari berikutnya pukul 07:00 WIB
  Dan balasannya menyebut "besok pagi jam 7", bukan format ISO

Skenario: Foto struk jadi pengingat jatuh tempo dengan lampiran
  Diberikan pengguna mengirim foto tagihan listrik
  Ketika satsy memprosesnya
  Maka dibuat satu item reminder dengan nominal dan tanggal jatuh tempo di judul
  Dan foto tersimpan sebagai attachment yang tertaut ke item itu
  Dan teks terekstrak tersimpan sebagai memory yang bisa dicari

Skenario: Voice note diproses
  Diberikan pengguna mengirim voice note 15 detik berbahasa Indonesia
  Ketika STT selesai
  Maka hasilnya diklasifikasi seperti pesan teks biasa
  Dan transkripnya tersimpan supaya bisa dicari nanti
  Dan seluruh proses selesai dalam waktu kurang dari 8 detik

Skenario: Satu pesan menghasilkan beberapa item
  Ketika pengguna mengirim "besok meeting jam 10 sama tim, terus sore harus kirim invoice ke klien B, jangan lupa beli kopi"
  Maka satsy membuat tiga item: satu event, satu task, satu task
  Dan membalas dengan satu pesan yang menyebut ketiganya

Skenario: Keyakinan rendah tetap menyimpan
  Diberikan pesan yang ambigu dan menghasilkan confidence di bawah 0,5
  Ketika satsy memprosesnya
  Maka isi pesan tetap tersimpan sebagai note
  Dan satsy mengajukan tepat satu pertanyaan klarifikasi

Skenario: Koreksi satu ketuk mengubah item
  Diberikan satsy baru membuat pengingat untuk besok jam 9
  Ketika pengguna menekan "Ganti waktu" dan mengetik "sore aja"
  Maka item yang sama diperbarui ke besok pukul 16:00
  Dan tidak ada item baru yang dibuat

Skenario: Waktu di masa lalu digeser ke depan
  Diberikan sekarang pukul 16:00 WIB
  Ketika pengguna mengirim "ingetin jam 3 rapat"
  Maka due_at bernilai besok pukul 15:00, bukan hari ini pukul 15:00

Skenario: File duplikat tidak diproses dua kali
  Diberikan pengguna mengirim PDF yang sama untuk kedua kalinya
  Ketika satsy menerimanya
  Maka sha256 dikenali dan file tidak diunggah ulang ke S3
  Dan satsy menyebutkan bahwa file ini sudah pernah disimpan
```

## 10. Data

Menulis ke `items`, `attachments`, `memories`, `messages`. Kolom `items.confidence` menyimpan keyakinan klasifikasi, dan `items.source_message_id` menyimpan asal-usulnya.

## 11. Edge case

| Kasus | Penanganan |
|-------|------------|
| Pesan terlalu panjang (> 4.000 kata) | Ringkas jadi memori, tawarkan untuk memecah jadi beberapa item |
| Gambar tanpa teks apa pun (foto pemandangan) | Simpan sebagai catatan dengan deskripsi visual; jangan paksa jadi tugas |
| PDF terenkripsi atau rusak | Simpan filenya, beri tahu bahwa isinya tidak bisa dibaca |
| Voice note dengan latar sangat berisik | Kalau STT gagal, minta diketik ulang. Jangan menebak. |
| Pengguna gratis mengirim voice note atau foto | Tolak sebelum media diunduh dan sebut jenis inputnya. Peredaman jadi sekali per hari belum dibangun (§4) |
| Pesan campuran: teks panjang dengan satu foto di paket gratis | Proses teksnya seperti biasa, tolak fotonya saja. Membuang seluruh pesan karena satu lampiran adalah kehilangan data yang tidak perlu |
| Bahasa daerah atau campur kode berat | Coba tetap proses; kalau gagal, minta klarifikasi |
| Pengguna melebihi kuota capture paket gratis | Beri tahu dengan jelas, tampilkan sisa kuota, tawarkan upgrade. Pesan tetap disimpan sebagai catatan. |
| Link ke situs yang memblokir crawler | Simpan URL dan judul yang bisa didapat, jangan gagal total |
| Beberapa pesan beruntun dalam 10 detik | Kumpulkan jadi satu konteks sebelum memproses — orang sering mengirim pikirannya dalam beberapa pesan pendek |

Poin terakhir sering terlewat dan efeknya besar: pengguna mengirim "besok", lalu "jam 10", lalu "meeting sama Pak Budi" dalam tiga pesan. Memproses satu per satu menghasilkan tiga item sampah.

## 12. Metrik

| Metrik | Target |
|--------|--------|
| Akurasi klasifikasi `kind` | ≥ 90% |
| Akurasi ekstraksi waktu | ≥ 92% |
| Tingkat koreksi pengguna | ≤ 10% |
| Latensi teks ujung ke ujung | p50 < 3 detik, p95 < 5 detik |
| Latensi voice note | p50 < 6 detik, p95 < 10 detik |
| Capture yang hilang tanpa jadi apa pun | 0 |

## 13. Ketergantungan

Membutuhkan Ingest Worker dan Agent Worker ([02](../02-arsitektur-teknis.md)), tool `create_item` dan `save_memory` ([04](../04-desain-ai-agent.md#5-tool)).
