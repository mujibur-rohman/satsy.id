# F13a — Satsy di grup untuk Max

Rancangan implementasi · 2026-09-27 · **Implementasi awal Telegram dan WhatsApp tersedia di kode; belum dirilis**

Dokumen ini merinci kemampuan grup milik satu pelanggan Max. Paket Bareng dan keanggotaan langganan bersama tetap ditunda di [F13](F13-grup-dan-paket-bareng.md). Aturan paket dan energy mengikuti [F11](F11-langganan-dan-pembayaran.md). Telegram dan WhatsApp punya gerbang kesiapan terpisah di §9.

## 1. Aturan produk

- Satu grup punya satu **pemilik**, yaitu pengguna dengan plan Max aktif yang menghubungkan grup itu. Orang yang sekadar menambahkan bot belum tentu pemilik.
- Pemilik boleh menghubungkan beberapa grup. Batas awal yang diusulkan: **3 grup aktif per akun Max**. Batas ini dapat diubah lewat konfigurasi tanpa migrasi data.
- Anggota grup lain boleh berpaket Gratis, Pro, Max, atau belum punya akun. Mereka dapat memanggil satsy di dalam grup tanpa upgrade. Mereka tidak memperoleh hak Max di chat pribadi.
- Semua pekerjaan AI di grup memotong energy **pemilik**, tepat sekali per giliran yang dijawab. Giliran grup tidak memotong energy anggota. Batas awal terpisah untuk menjaga biaya: **100 giliran grup per pemilik per siklus energy**, dan **5 giliran per anggota per hari per grup**. Kedua angka ini usulan uji coba, **belum boleh dijanjikan di halaman harga sebelum biaya diuji**. Saat salah satu batas habis, tolak sebelum pemanggilan model dan jangan mengurangi energy.
- Hanya permintaan yang menyebut bot atau membalas pesan bot yang dilayani. Pesan lain tidak disimpan, tidak dikirim ke model, dan tidak dipakai untuk memori atau personalisasi. Untuk Telegram, privacy mode bot harus tetap aktif **dan bot harus menjadi anggota biasa, bukan admin**; admin bot menerima semua pesan grup walau privacy mode aktif. Aktivasi dikunci oleh `TELEGRAM_GROUP_PRIVACY_CONFIRMED=false` sampai operator memeriksa pengaturan @BotFather, lalu mengubahnya ke `true`. Klaim ini harus diuji terhadap semua jenis update sebelum dirilis.
- Seluruh data yang dibuat di grup bersifat **milik grup**. Jalur grup menggunakan `AgentService`, prompt, persona, dan registry tool yang sama dengan chat pribadi, tetapi setiap tool menerima identitas ruang kerja grup (`workspace_user_id`). Item, memori, file, transaksi, dan riwayat grup tidak dapat dibaca dari chat pribadi atau grup lain. Kalender grup saat ini hanya menyimpan acara internal, tanpa sinkronisasi Google Calendar. Pemilik dapat melihat item grup dari tampilan grup di dashboard dan seluruh data grup dalam ekspor akun.
- Pengingat dari item grup dikirim ke grup. Jika bot sudah tidak aktif di grup, pengingat grup yang tersisa dibatalkan; tidak dialihkan ke chat pribadi.

## 2. Menghubungkan grup Telegram

1. Pengguna Max memilih **Hubungkan grup Telegram** di dashboard. Server membuat permintaan aktivasi sekali pakai yang kedaluwarsa dalam 10 menit. Pengguna mendapat tautan untuk menambahkan bot dan petunjuk menjalankan `/sambunggrup KODE` di grup.
2. Saat bot ditambahkan, adapter menerima perubahan keanggotaan bot. Bot mengirim **satu** pesan singkat yang menjelaskan bahwa hanya pesan yang memanggilnya diproses, item di grup terlihat oleh anggota grup, dan admin Max perlu mengaktifkan grup dalam 10 menit. Bot belum menerima permintaan AI pada tahap ini.
3. Admin menjalankan `/sambunggrup KODE` di grup. Server memeriksa secara transaksional: kode masih berlaku dan belum dipakai; pengirim perintah adalah identitas Telegram yang tertaut ke pemilik Max; pengirim ada di daftar admin grup menurut Telegram; **bot tidak ada di daftar admin**; batas grup aktif belum tercapai. Kode terikat ke pemilik dan kanal, lalu dibakar hanya setelah aktivasi berhasil.
4. Grup menjadi aktif dan bot mengirim pesan perkenalan/transparansi satu kali. Repetisi update join atau perintah aktivasi tidak membuat grup atau pesan ganda.
5. Jika yang mencoba mengaktifkan adalah pengguna non-Max, bot menjawab singkat bahwa admin berpaket Max perlu menghubungkan grup. Jika tidak ada aktivasi sah dalam 10 menit, bot keluar. Jangan menyebut paket, tagihan, atau identitas pemilik tertentu kepada seluruh grup.

**Jangan gunakan `/start` atau kode penautan kanal pribadi di grup.** Semua jenis chat Telegram selain `private` harus ditolak sebelum alur penautan akun. Saat ini adapter memakai `chat.id` sebagai `channelUserId` tanpa membedakan jenis chat, sehingga kode penautan yang dikirim di grup berisiko mengikat akun pribadi ke ID grup. Perbaikan pagar ini adalah prasyarat rilis, bukan bagian opsional.

Jika grup Telegram berubah menjadi supergrup dan ID kanal berubah, pindahkan identitas kanal pada grup yang sama secara idempoten. Bila bot dikeluarkan oleh admin, tandai grup tidak aktif, jeda pengingatnya, dan tampilkan status itu kepada pemilik di dashboard.

## 3. Perilaku saat dipanggil

| Keadaan | Respons |
|---|---|
| Grup belum aktif | Tidak memproses permintaan AI. Hanya perintah aktivasi yang diterima. |
| Grup aktif, anggota belum punya akun satsy | Tetap dilayani dengan kuota pemilik; tidak dibuatkan akun bayangan. |
| Anggota Gratis atau Pro di grup milik Max | Tetap dilayani di grup; paket pribadinya tidak berubah. |
| Anggota grup juga Max | Tetap memakai kuota pemilik grup, supaya satu giliran punya satu pembayar yang jelas. |
| Energy pemilik habis | Balas singkat di grup bahwa jatah grup sedang habis dan kapan terisi; jangan sebut saldo pribadi secara rinci. |
| Batas grup atau anggota tercapai | Jelaskan batas grup secara singkat; jangan menjalankan model atau memotong energy. |
| Bot tidak lagi menjadi anggota grup | Tidak ada respons atau pengingat; status dashboard menunjukkan terputus. |

Permintaan yang masuk bersamaan diproses dengan kunci pemilik/grup sehingga batas energy dan batas grup tidak terlewati. Balasan yang gagal tidak memotong energy. Hanya teks di rilis pertama; lampiran, voice note, pembacaan URL, kalender, dan aksi terhadap data pribadi tidak tersedia di grup sampai aturan biaya dan privasinya dirancang tersendiri. Link teks boleh disimpan sebagai teks item, tetapi tidak diambil otomatis.

## 4. Kepemilikan, akses, dan privasi

- Kunci otorisasi data grup adalah `workspace_user_id` yang terikat ke satu `groups.id`. Tool memakai repository yang membatasi data berdasarkan identitas ruang kerja tersebut; pemilik dan anggota tidak pernah memakai `user_id` akun pribadi sebagai identitas tool di grup. Status grup dan hak Max diperiksa sebelum giliran AI, pengiriman balasan, serta pengingat.
- Item grup boleh mencatat ID kanal pengirim dan nama tampilan saat membuat item untuk atribusi. Jangan menyimpan profil atau membuat `users` untuk anggota yang belum mendaftar. Sediakan cara menghapus atribusi itu bila diminta.
- Anggota grup mengetahui item yang dibuat di grup dapat dilihat semua anggota grup. Pesan transparansi dikirim saat aktivasi. Klaim “pesan lain tidak dibaca” berarti kontennya tidak boleh masuk log, queue AI, tabel percakapan, analitik isi, atau telemetry.
- Keluaran di grup tidak boleh mencantumkan item pribadi, saldo, email, nomor telepon, atau detail langganan pemilik. Identitas pengirim perintah diteruskan terpisah dari ID grup; jangan menyamakan keduanya.
- Satu grup hanya punya satu pemilik aktif. Pemindahan kepemilikan membutuhkan alur eksplisit: pemilik lama melepas, lalu admin Max baru mengaktifkan. Kode aktivasi orang lain tidak boleh diam-diam mengambil alih grup.

## 5. Paket berubah dan grup terputus

Hak grup mengikuti `planTier()` yang efektif, termasuk masa tenggang pembayaran yang memang berlaku dan pembatalan yang tidak mendapat masa tenggang. Setiap giliran dan setiap pengiriman pengingat memeriksa hak saat itu, bukan hanya saat aktivasi.

Saat hak Max berakhir, tandai grup nonaktif, batalkan pengingat grup yang tersisa, kirim **satu** pesan perpisahan yang umum, lalu keluar. Proses berkala merekonsiliasi grup yang tidak menerima pesan agar bot tidak tertinggal di sana. Item grup tetap tersimpan dan dapat dilihat pemilik di dashboard; tidak dikirim ke chat pribadi. Bila pemilik kembali ke Max, ia perlu menghubungkan grup lagi dan membuat ulang pengingat yang dibatalkan. Jika pemilik menghapus akun, perlakukan item grup menurut alur penghapusan akun dan beri pemberitahuan sebelum keluar jika kanal masih tersedia.

## 6. Data dan kontrak yang perlu ditambah

- `groups`: `id`, `owner_user_id`, `channel`, `channel_group_id`, `title`, `status` (`pending`, `active`, `left`, `suspended`), `joined_at`, `activated_at`, `left_at`, dan kunci unik `(channel, channel_group_id)`.
- `group_activation_requests`: hash kode, pemilik, kanal, waktu kedaluwarsa/pakai. Kode mentah tidak masuk log. Batasi percobaan per grup dan pengirim.
- `group_usage`: pemilik, siklus energy, jumlah giliran grup, serta counter harian per `(group_id, sender_channel_id)`; update atomik bersama pencatatan energy.
- Setiap grup memiliki baris `users` internal berjenis `group` yang tidak bisa login. Tabel `items`, `memories`, `attachments`, dan data fitur lain memakai `user_id` ruang kerja ini agar tool pribadi bisa dipakai ulang dengan cakupan data grup. `group_items` adalah tabel lama; migrasi menyalin isinya ke `items` ruang kerja dan membatalkan pengingat lama supaya tidak terkirim dua kali. Identitas pengirim dan riwayat pesan grup tetap dicatat terpisah dari pemilik Max.
- `InboundMessage` perlu memisahkan `chatId`, `chatType`, `senderId`, mention/reply target, dan event keanggotaan. Jangan memaksa ID grup ke `channelUserId` yang saat ini berarti identitas tautan pribadi.
- Adapter Telegram perlu menerima update keanggotaan, memeriksa admin, dan mendukung `leaveChat`. Gateway memisahkan router `private` dan `group` **sebelum** pembacaan kode `/start`, ingest, dan antrean AI.
- Antrean balasan dan pengingat membawa `groupId`/tujuan grup secara eksplisit. Idempotency key memuat kanal, grup, dan ID pesan/occurrence agar retry tidak menggandakan balasan.

## 7. Kriteria penerimaan inti

1. Admin Pro/Gratis menambahkan bot: tidak ada giliran AI, tidak ada item, tidak ada energy terpakai; grup mendapat petunjuk umum dan bot keluar setelah jendela aktivasi.
2. Admin Max mengaktifkan grup: bot menyampaikan transparansi sekali; anggota tanpa akun dapat membuat pengingat grup; energy pemilik berkurang sekali.
3. Anggota bertukar pesan biasa tanpa memanggil bot: tidak ada isi pesan di database, antrean AI, log, atau permintaan model.
4. Anggota meminta daftar tugas di grup: hanya tugas ruang kerja grup itu yang tampil, meski pemilik punya tugas pribadi atau tugas di grup lain.
5. Kode `/start` pribadi di grup tidak menautkan akun ke grup; kode aktivasi grup tidak bisa dipakai oleh anggota yang bukan admin/pemilik.
6. Dua panggilan serentak pada sisa energy/batas grup terakhir menghasilkan paling banyak satu giliran berbayar.
7. Paket Max berakhir atau bot dikeluarkan: tidak ada pengingat grup yang terkirim; item tetap dapat dilihat pemilik di dashboard dengan status dibatalkan.
8. Update join, aktivasi, panggilan, dan pengingat yang dikirim ulang tetap idempoten.

## 8. Urutan implementasi

1. Tutup celah Telegram: filter jenis chat sebelum alur penautan pribadi dan pastikan grup yang belum aktif tidak masuk pipeline AI.
2. Tambah model grup, aktivasi admin Max, event keanggotaan, serta alur keluar otomatis.
3. Tambah isolasi item dan pengingat grup beserta pemeriksaan akses di seluruh query.
4. Tambah energy/kuota, tampilan dashboard, pesan transparansi, dan pengujian privasi serta concurrency.
5. Uji biaya nyata untuk menentukan angka final batas grup sebelum klaim harga diperbarui.

## 9. Gerbang WhatsApp

Adapter WAHA kini mengolah ID grup, ID pengirim, event masuk/keluar, serta peran admin. Pesan biasa disaring di webhook sebelum antrean: hanya `/satsy`, mention nomor bot, atau balasan yang terbukti menuju pesan bot yang diteruskan. Tidak ada privacy mode yang ditegakkan platform seperti Telegram. `WHATSAPP_GROUPS_ENABLED=false` menjaga aktivasi tetap tertutup sampai alur ini diuji pada engine WAHA yang dipakai, termasuk @lid, event yang terduplikasi, dan dampak lalu lintas pada kesehatan nomor WhatsApp ([F12](F12-ketahanan-kanal-whatsapp.md)). Untuk @lid, server mencoba pemetaan WAHA ke nomor tertaut; jika pemetaan tidak tersedia, aktivasi ditolak. Jangan mengaktifkan NOWEB Store hanya untuk mengatasi ini tanpa peninjauan privasi karena store menyimpan pesan. Halaman harga tetap menyebut WhatsApp menyusul pengujian sampai gerbang itu lulus.
