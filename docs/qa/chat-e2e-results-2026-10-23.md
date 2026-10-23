# Hasil implementasi chat E2E — 23 Oktober 2026

Implementasi fase 1–4 tersedia, tetapi gate kelulusan fase 1 belum hijau. Smoke RSP-REM-001 mencapai AI asli di kedua channel, lalu meminta klarifikasi pagi/malam dan tidak membuat reminder 09.00. Pemilik repo mengizinkan fase 2–4 diteruskan dengan kegagalan ini dicatat. Perilaku produk tidak diubah untuk meluluskan katalog. Fase 5/channel asli tidak dikerjakan.

## Implementasi

- Fake WAHA dan Telegram menangkap kiriman teks/file, media masuk, tombol, dan long polling; pesan masuk melewati adapter, gateway, Redis, agent-worker, ingest-worker, database, serta AI asli.
- Suite terpisah memerlukan `E2E_CHAT_REAL_AI=1`, key developer, database tepat `satsy_e2e`, dan Redis index 9 sebelum persiapan atau proses dimulai. Suite web tetap memakai fake AI.
- Seluruh 185 ID katalog ada tepat sekali dalam 11 YAML. Ada 13 ID smoke. Varian, channel, dan repeat menghasilkan 1.146 eksekusi, tanpa retry Playwright.
- Assertion memeriksa isi DB dan mutasi di luar ekspektasi, waktu menurut timezone user, serta aturan F-01–F-16. Fixture gambar, PDF, dan voice sepenuhnya sintetis.
- Laporan HTML mandiri memuat bubble chat, media, tombol, aturan gagal, expected/actual DB, filter, model/token, daftar skip, dan kelompok flaky.
- Perubahan produk terbatas pada konfigurasi `TELEGRAM_API_URL`, pemakaiannya untuk method/download, dan unit test default URL publik.

Petunjuk menjalankan dan asumsi katalog: [Chat E2E README](../../projects/e2e/chat/README.md).

## Hasil AI asli

| Hasil | Eksekusi |
|---|---:|
| Lulus | 222 |
| Gagal | 877 |
| Skip | 47 |
| Belum berjalan | 0 |
| Total | 1.146 |

WhatsApp: 106 lulus, 448 gagal, 22 skip. Telegram: 116 lulus, 429 gagal, 25 skip. Ada **62 kelompok case/channel/varian** yang lulus hanya 1–2 dari 3 pengulangan.

Run penuh awal memakai enam worker dan selesai dalam sekitar 44 menit. Setelah memperbaiki race pada helper penantian file, FILE-007/008 diuji ulang di kedua channel, masing-masing tiga kali: 6 lulus dan 6 gagal. FILE-007 seluruhnya lulus; FILE-008 seluruhnya tetap gagal. Hasil final mengganti hanya 12 eksekusi itu, dengan hitungan keseluruhan tetap sama. Hasil awal dan metadata kedua run dipertahankan; ini bukan retry tersembunyi.

Laporan mengelompokkan 21 pasangan case/channel dengan kegagalan sesuai gap/keputusan PO yang diketahui dan 292 pasangan dengan temuan baru. Satu pasangan dapat memiliki keduanya. Ini pengelompokan assertion terhadap katalog, bukan jumlah bug produk yang telah dikonfirmasi satu per satu.

Temuan yang terlihat langsung dalam transcript:

- **RSP-REM-001, kedua channel:** meminta pagi/malam untuk “ingetin besok jam 9 bayar listrik”; tidak ada item dibuat.
- **RSP-FILE-002, kedua channel:** struk tanpa caption langsung mencatat pengeluaran Rp45.000. Katalog mengharapkan klarifikasi sebelum transaksi dibuat.
- **RSP-FILE-008, kedua channel:** tiga file bernama sama di folder berbeda langsung dikirim, bukan ditawarkan sebagai kandidat bernomor. Terjadi pada semua pengulangan setelah helper diperbaiki.
- **RSP-HUM-090:** sticker WhatsApp dibalas/disimpan dan memakai energy; Telegram mengabaikannya dan lulus pada tiga pengulangan.
- **RSP-GEN-009:** energy habis berhasil diuji melalui seed dan lulus di kedua channel.

Sebelas ID ditunda, menghasilkan 47 skip: REM-019/020, TSK-012, FIN-014, dan CH-003 menunggu aksi quote/tombol G7; FILE-011 dan HUM-100 menunggu judul gabungan G8; GEN-008 memerlukan fault injection; CH-005 memerlukan harness grup; HUM-005 memerlukan seam waktu/state untuk konteks tiga jam; HUM-018 memerlukan prasyarat hari Senin. Detail alasan tersimpan dalam YAML dan laporan.

## Validasi harness dan regresi

- Unit test offline chat: **91 lulus**; tidak menggunakan AI, DB, atau browser.
- Unit test API terkait Telegram/WAHA: **51 lulus** dalam empat file.
- Build API, TypeScript E2E (`tsc --noEmit`), lint file chat/fake/config, dan `git diff --check` lulus.
- HTML diperiksa pada lebar desktop dan mobile; filter bekerja dan tidak ada overflow horizontal.

Regresi web lengkap selesai: **184 lulus, 17 gagal, 35 skip** dari 236 tes, sekitar 22 menit, tanpa error runner. Run memakai satu worker dan nol retry; build API yang sudah diverifikasi digunakan kembali (`E2E_SKIP_BUILD=1`, `E2E_SKIP_WARMUP=1`). Gate “suite web tetap lulus” belum terpenuhi.

Kasus web yang gagal: ONB-006, REM-002, TASK-004, TASK-012, NOTE-001, CAL-010, FILE-004, FILE-013, SET-008, SET-013, BILL-001, PRIV-003, X-002, X-003, X-004, X-006, dan X-010. [Ringkasan regresi web](../../projects/e2e/reports/web-regression-summary.json) memuat assertion tiap kegagalan; [laporan Playwright](../../projects/e2e/reports/html/index.html) memuat screenshot dan trace.

Dua kegagalan API sudah dibandingkan dengan HEAD awal `65180eba425e8e35163299af307da77eb94d8dcc`: REM-002 (judul reminder kosong) dan TASK-004 (tanggal tugas lampau) sama-sama menerima HTTP 201 pada HEAD maupun working tree. Bukti: [perbandingan baseline](../../projects/e2e/reports/chat/web-baseline-comparison.json). Lima belas kegagalan web lainnya belum dinyatakan sebagai regresi atau bug lama tanpa perbandingan baseline. Tidak ada perubahan perilaku produk atau pelemahan assertion untuk membuat suite hijau.

## Model dan estimasi biaya

Konfigurasi developer dipertahankan: provider OpenAI; model utama `gpt-5-nano`; routing/degraded dan vision `gpt-4o-mini`; embedding `text-embedding-3-large`; transkripsi `gpt-4o-mini-transcribe`. Konfigurasi produksi tidak tersedia untuk dibandingkan.

Hasil final mencatat 18.528.455 token input (termasuk 12.944.256 cached) dan 629.697 token output. Estimasi teks berdasarkan model yang tersimpan adalah **sekitar US$0,60 sebagai batas bawah**, memakai snapshot harga [GPT-5 nano](https://developers.openai.com/api/docs/models/gpt-5-nano) dan [GPT-4o mini](https://developers.openai.com/api/docs/models/gpt-4o-mini). Ini bukan total tagihan: sebagian penggunaan router terkumpul di bawah model utama, dan panggilan vision, embedding, transkripsi, serta panggilan lain yang tidak tersimpan di pesan belum tercakup. Nilai `cost_micro_usd` produk sendiri tercatat nol; angka estimasi dihitung oleh reporter.

## Artefak lokal

Folder `projects/e2e/reports/` diabaikan Git. Artefak berikut tersedia di workspace ini; kode generator, skenario, fixture, dan ringkasan ini merupakan sumber yang dapat disimpan di repo.

- [Laporan HTML mandiri](../../projects/e2e/reports/chat/index.html)
- [Temuan known/new dan daftar flaky](../../projects/e2e/reports/chat/findings.md)
- [Ringkasan JSON](../../projects/e2e/reports/chat/summary.json)
- [Hasil penuh awal](../../projects/e2e/reports/chat/full-initial-results.json), [validasi ulang file](../../projects/e2e/reports/chat/file-rerun-results.json), dan [hasil final](../../projects/e2e/reports/chat/results.json)
- [Log unit chat](../../projects/e2e/reports/chat-unit-final.log) dan [log unit API](../../projects/e2e/reports/logs/chat-api-unit.log)
- [Log regresi web](../../projects/e2e/reports/web-regression-final.log)
- [Hasil JSON web](../../projects/e2e/reports/results.json) dan [ringkasan kegagalan web](../../projects/e2e/reports/web-regression-summary.json)
