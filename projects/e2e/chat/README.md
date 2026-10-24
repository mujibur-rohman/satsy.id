# Chat E2E

Hasil implementasi dan run penuh pertama: [ringkasan QA 23 Oktober 2026](../../../docs/qa/chat-e2e-results-2026-10-23.md).

Suite ini mengirim input ke webhook WAHA bertanda tangan atau antrean long-poll Telegram, lalu memeriksa balasan adapter dan data `satsy_e2e`. Gateway, antrean Redis, agent-worker, ingest-worker, database, dan AI berjalan sungguhan. Fake hanya menggantikan layanan channel, email, pembayaran, dan object storage.

Jalankan dari `projects/e2e` menggunakan Node 24+:

```sh
npm ci
npm run test:chat:unit
npm run catalog:chat
E2E_CHAT_REAL_AI=1 npm run test:chat:smoke
E2E_CHAT_REAL_AI=1 npm run test:chat
npm run report:chat
```

`test:chat:unit` tidak memerlukan database, Docker, browser, atau AI. Suite web tetap menggunakan `npm test` dan konfigurasi lamanya. Stack web dan chat menggunakan port default yang sama: hentikan stack web sebelum menjalankan chat. Konfigurasi chat menolak menggunakan server yang sudah berjalan, agar tidak mengambil proses dengan provider/config yang salah.

Sebelum menyalakan proses atau migrasi, suite chat memerlukan opt-in `E2E_CHAT_REAL_AI=1`, kredensial provider, database tepat `satsy_e2e`, Redis index 9, serta endpoint OpenAI asli. Kredensial dan konfigurasi model berasal dari `projects/api/.env`, dengan override environment proses. Provider Kie tetap membutuhkan key OpenAI untuk routing/media/embedding. Tidak ada kredensial yang ditulis ke laporan.

Runner menggunakan 2 worker, tanpa retries, timeout 180 detik/test. `E2E_CHAT_WORKERS=4` mengatur paralelisme. Gunakan grep Playwright untuk bagian tertentu:

```sh
E2E_CHAT_REAL_AI=1 npm run test:chat -- --grep 'RSP-FIN-002'
```

## Mode core (untuk fixing harian)

```sh
E2E_CHAT_REAL_AI=1 npm run test:chat:core
```

Mode core menjalankan 65 test, bukan 1.146 (termasuk `RSP-CH-005` yang selalu jalan di grup). Isinya satu perwakilan per perilaku dari [core.yaml](core.yaml): channel WhatsApp saja (Telegram ikut hanya untuk grup bertanda `telegram: true`), varian pertama, dan satu kali jalan. `E2E_CHAT_REPEAT=3` mengulang setiap test. Setiap grup mencatat case lain yang memakai jalur kode yang sama, jadi kalau perwakilannya lulus, case di grup itu diharapkan ikut lulus. Pastikan dengan satu run penuh `npm run test:chat` sebelum rilis. `test:chat:unit` memastikan setiap case katalog yang bisa dijalankan masuk ke tepat satu grup.

## Mode grup (replay skenario pribadi di grup)

```sh
E2E_CHAT_REAL_AI=1 npm run test:chat:group:core   # perwakilan core, di grup
E2E_CHAT_REAL_AI=1 npm run test:chat:group        # semua skenario, di grup
npm run report:chat:group                         # reports/chat-group/index.html
```

`E2E_CHAT_GROUP=1` menjalankan ulang setiap skenario pribadi di dalam grup yang sudah aktif. Skenario baru otomatis ikut tanpa perlu ditulis ulang. Setiap test membuat owner berpaket Max, grup aktif, dan workspace grup (`account_kind = 'group'`) dengan baris yang sama seperti hasil `/sambunggrup`. Aktivasinya sendiri tidak dites di sini. Pesan dikirim owner ke chat grup dengan panggilan `/satsy` (WhatsApp) atau mention `@satsy_e2e_bot` (Telegram). Sticker, lokasi, dan kontak dikirim tanpa panggilan, sama seperti anggota grup biasa.

Perbedaan dibanding mode pribadi:
- DB dan `agent_turns` diperiksa di workspace grup. Energy (`energyEmpty`, `energyUnchanged`) diperiksa di owner, karena owner yang membayar.
- Balasan tidak boleh memuat nama pribadi owner.
- Batas 5 panggilan per anggota per hari di-reset sebelum setiap turn, agar skenario panjang tidak terpotong.
- `plan` di skenario diabaikan karena grup selalu memakai Max.

Case yang tidak berlaku di grup diberi `groupSkip: <alasan>`. Case yang memang selalu berjalan di grup, seperti `RSP-CH-005`, diberi `chatType: group`. Laporan grup disimpan terpisah di `reports/chat-group/`.

Ada 185 ID katalog di 11 file YAML, 13 ditandai smoke. Varian input/persona, channel, dan repeat menghasilkan 1.146 test terdaftar. Sumber `T` default 1 kali; `A` dan `A→T` 3 kali. Setiap varian memakai user, channel ID, dan seed sendiri. Semua ID harus muncul tepat sekali di YAML; varian berada di bawah ID yang sama.

`target`, `later`, dan `manual` memerlukan alasan. Gap G1–G8 dan keputusan PO dicatat sebagai metadata, bukan alasan mengubah hasil menjadi lulus. Ada 10 ID yang ditunda: aksi quote/tombol F-14/F-15, dua target F-16, fault injection, konteks 3 jam, dan prasyarat hari Senin. Lihat `npm run catalog:chat` dan laporan untuk alasan per ID. Energy habis dijalankan melalui seed `energy_usage`, bukan tabel lama `usage_counters` yang sudah dihapus migrasi.

Tanggal dihitung saat test di timezone user dengan Luxon. Jam tetap dibandingkan persis; `now+Nm` memiliki toleransi 2 menit. `@date:kemarin` membandingkan tanggal lokal ketika katalog tidak menentukan jam. `next 09:00` adalah kejadian 09.00 berikutnya. Case dengan tanggal relatif dilewati dalam 15 menit sebelum tengah malam zona user.

DB snapshot membandingkan isi baris, termasuk perubahan dengan jumlah baris tetap. Hanya domain yang dideklarasikan boleh berubah, dan mutasi harus cocok dengan matcher. Pembacaan yang memperbarui metadata akses memori dikecualikan; isi memori tetap diperiksa. Chunk dokumen hasil ingest hanya boleh ditambahkan bila terhubung ke attachment milik user tersebut dan skenario secara eksplisit mengizinkannya. Judul memori dipetakan ke `summary`; judul transaksi ke `description` sesuai skema aktual. Nama foto dapat diturunkan dari isinya oleh produk, sehingga matcher foto mengecek nama tersimpan, bukan memaksakan nama upload.

Helper balasan memeriksa periode hening sekaligus `agent_turns.completed_at`. Ini mencegah teks atau file terakhir terpotong saat pacing WhatsApp lebih panjang dari 3 detik. Kasus yang harus hening juga menunggu pemrosesan inbound selesai, dengan fallback observasi 10 detik untuk payload yang diabaikan adapter.

Fixture sepenuhnya sintetis dan diberi penanda DATA UJI. PDF dan gambar dengan tanggal relatif diregenerasi sebelum stack berjalan. Voice note Ogg disimpan di repo; regenerasi opsional dengan `npm run fixtures:chat` memakai macOS `say -v Damayanti` dan ffmpeg. Tidak memerlukan TTS berbayar. `bensin.ogg` tersedia untuk skenario berikutnya; tiga voice note memakai pengingat, bensin, dan filler seperti pada plan.

Laporan mandiri ada di `reports/chat/index.html`, ringkasan dan temuan di `summary.json` dan `findings.md`. Laporan menampilkan bubble, tombol Telegram, fixture gambar/audio, aturan gagal, expected/actual DB, sumber T/A/A→T, gap, hasil per bagian/channel, dan kelompok flaky. Jika stack gagal start, laporan menyebut run belum selesai dan jumlah test yang belum berjalan; nol test tidak ditampilkan sebagai sukses.

Token/model dikumpulkan dari pesan outbound sebelum user dihapus. Estimasi biaya memakai snapshot harga teks terverifikasi 23 Oktober 2026 dari [GPT-5 nano](https://developers.openai.com/api/docs/models/gpt-5-nano) dan [GPT-4o mini](https://developers.openai.com/api/docs/models/gpt-4o-mini). Ini batas bawah, bukan tagihan total: panggilan router/vision/embedding/transkripsi yang tidak disimpan di `messages` belum tercakup. Model tanpa harga ditampilkan, tidak diberi harga tebakan. Konfigurasi produksi tidak tersedia untuk dibandingkan dengan `.env` developer.

Interpretasi katalog yang tidak tunggal dicatat di komentar/`catalog.reply`: misalnya pertanyaan nominal pasti untuk rentang uang dan cabang klarifikasi aman untuk bahasa daerah. Data katalog asli tetap disimpan di `catalog`, sedangkan turn mengekspresikan input konkret; teks seperti `(ada acara)` menjadi seed, bukan dikirim sebagai pesan user.

Run nyata pertama RSP-REM-001 (23 Oktober 2026) gagal pada kedua channel karena router menanyakan pagi/malam untuk input `ingetin besok jam 9 bayar listrik`; tidak ada item dibuat. Pemilik repo mengizinkan implementasi fase 2–4 berlanjut dengan kegagalan baseline ini tetap dicatat. Tidak ada perilaku produk yang diubah untuk melewati test.

Hasil run penuh awal disimpan di `reports/chat/full-initial-results.json`. Setelah memperbaiki race pada penantian kiriman file, FILE-007/008 diuji ulang (12 test, tanpa retry) di `file-rerun-results.json`; `results.json` dan HTML final menggunakan hasil validasi terbaru untuk 12 test tersebut, dengan metadata kedua run tetap terlihat. Tidak ada perubahan kode produk untuk membuat test lulus.
