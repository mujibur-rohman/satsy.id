# Riset Pasar & Kompetitor

Tanggal riset: 2026-09-04. Semua angka di bawah punya sumber; yang tidak bersumber ditandai sebagai estimasi.

## 1. Memoris (memoris.id) — kompetitor langsung

Asisten AI personal lewat chat WhatsApp dan Telegram, pasar Indonesia.

**Fitur yang mereka umumkan:**
- Pengingat tanpa batas, sekali jalan maupun berulang
- Pembuatan acara dan online meeting dengan undangan otomatis
- To-do list, pelacakan progres, assign tugas ke anggota tim
- Penyimpanan dokumen, foto, link, dan data pribadi
- Penyimpanan kontak penting
- "Pusat Memori" — tanya balik ke dokumen yang sudah disimpan, ringkas proposal, baca nominal dan jatuh tempo dari invoice
- Dashboard web untuk melihat semua data lintas perangkat
- Integrasi Google Drive & Google Calendar
- Persona chat yang bisa diganti
- Brankas catatan terenkripsi

**Positioning:** "Asisten AI Pribadi Lewat Chat" — "Semua hal penting sekarang bisa diatur lewat chat."

**Keamanan sebagai jualan:** infrastruktur Cloudflare R2 (ISO 27001, SOC 2 Type II), enkripsi at-rest, klaim kepatuhan UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi.

**Traksi yang mereka klaim di landing page:** 1.044+ pengguna, 9.234+ pengingat dibuat, 377+ tugas selesai, kepuasan 9/10.

**Harga:** promo launching Rp19.000/bulan. Detail tier tidak dipublikasikan di halaman publik.

**Ukuran situs:** sitemap hanya berisi 6 URL (beranda + 5 halaman fitur). Tidak ada halaman harga, blog, dokumentasi, atau changelog yang terindeks. Ini perusahaan yang masih sangat awal.

### Celah yang bisa dimanfaatkan

1. **Reaktif, bukan proaktif.** Semua fitur yang mereka iklankan berbentuk "kamu suruh, dia kerjakan". Tidak ada satu pun klaim tentang asisten yang memulai percakapan lebih dulu.
2. **Biaya WhatsApp resmi akan menekan mereka.** Lihat bagian 3.
3. **Fitur tim di produk personal.** Assign tugas ke anggota tim menambah kompleksitas tanpa memperdalam nilai untuk pengguna individu, yang jumlahnya jauh lebih banyak.
4. **Tidak ada bukti kedalaman memori.** "Pusat Memori" seperti dijelaskan adalah pencarian dokumen, bukan model mental tentang penggunanya.

## 2. Pemain lain

| Produk | Kanal | Fokus | Harga | Catatan |
|--------|-------|-------|-------|---------|
| **Dola** | WhatsApp, iMessage, Telegram | Kalender saja | Gratis (terbatas) + $9,99/bln | Paling mirip secara kanal, tapi cakupan jauh lebih sempit. Menerima teks, suara, dan gambar. |
| **Martin AI** | Telepon, SMS, WhatsApp, email, Slack | Asisten penuh, bisa menelepon dan mengirim SMS atas nama pengguna | ~$21–30/bln | Ambisi paling besar, harga paling mahal. Pasar AS. |
| **Saner.ai / Mem / Vellum** | Web app | "Second brain", catatan + memori | Beragam | Bukan chat-first. Kompetitor tidak langsung. |
| **LihAI** | WhatsApp | Asisten umum Indonesia | — | Tanpa registrasi, tanpa install. |
| **Rental AI** | WhatsApp, Telegram | Bisnis + personal | — | Balas chat pelanggan, kelola toko online, jadwal, pembukuan. |

Ukuran pasar asisten AI personal global disebut $4,84 miliar pada 2026 dengan proyeksi menuju $19,6 miliar.

## 3. Temuan kritis: ekonomi WhatsApp berubah 1 Oktober 2026

Ini temuan paling penting dari riset dan menentukan model bisnis.

**Kondisi sekarang:** balasan free-form di dalam 24-jam customer service window gratis. Sebuah bot bisa membalas berapa kali pun tanpa biaya pesan.

**Mulai 1 Oktober 2026:** Meta menagih *service message* — balasan free-form di dalam window, termasuk yang dikirim agen manusia maupun bot/AI pihak ketiga. Tarifnya sama dengan tarif utility/authentication di negara bersangkutan, **tanpa diskon volume**.

**Tarif Indonesia (Juli 2026):**

| Kategori | Tarif per pesan | Ditambah |
|----------|-----------------|----------|
| Marketing | Rp586,33 | PPN 11% |
| Utility | Rp356,65 | PPN 11% |
| Authentication | Rp356,65 | PPN 11% |

Service message akan mengikuti tarif utility, jadi ~Rp356,65 + PPN = **~Rp396 per balasan**.

**Artinya untuk asisten chat:**

| Intensitas pakai | Balasan/bulan | Biaya pesan/bulan |
|------------------|---------------|-------------------|
| Ringan (3/hari) | 90 | ~Rp35.600 |
| Sedang (10/hari) | 300 | ~Rp118.800 |
| Berat (25/hari) | 750 | ~Rp297.000 |

Model "Rp19.000/bulan, chat sepuasnya lewat WhatsApp API resmi" tidak bisa hidup setelah 1 Oktober 2026. Ini bukan kelemahan yang bisa ditutupi efisiensi — biayanya linear terhadap jumlah pesan dan tidak ada diskon volume.

Ini juga sebabnya **asisten proaktif mustahil dibangun di atas WhatsApp API resmi dengan harga konsumen Indonesia**: setiap pesan proaktif adalah pesan berbayar, dan pesan yang dikirim di luar window justru masuk kategori template yang lebih mahal.

## 4. Temuan kritis: retensi adalah pembunuh kategori ini

Data 2026 untuk aplikasi berbasis AI:

- Aplikasi AI kehilangan pelanggan berbayar **~30% lebih cepat** dari aplikasi non-AI. Retensi tahunan 21,1% vs 30,7%.
- Aplikasi AI memonetisasi 39% lebih baik tapi churn 30% lebih cepat — "paradoks retensi".
- **21% pengguna berhenti setelah satu sesi.** 77% pengguna aktif harian baru hilang pada hari ketiga.
- Penyebab yang paling sering disebut: efek "wow" di penggunaan pertama memudar karena produk tidak pernah menyatu ke rutinitas harian. Pengguna menabrak *novelty cliff* — AI-nya mengesankan, tapi tidak esensial.
- Kategori ini menarik banyak "AI tourist": daftar, coba sekali, pergi.

Kesimpulan yang dipakai sebagai dasar desain satsy: **AI bukan strategi retensi, AI adalah keunggulan akuisisi.** Yang menahan pengguna adalah kebiasaan harian, dan kebiasaan harian hanya terbentuk kalau produknya yang memulai kontak.

## 5. Kesimpulan strategis

1. Bertarung langsung dengan Memoris masuk akal — mereka masih sangat awal, produknya reaktif, dan struktur biaya mereka akan tertekan bulan depan.
2. Pembeda yang dipilih adalah **proaktivitas**, bukan kelengkapan fitur. Fitur bisa ditiru dalam hitungan minggu; struktur biaya yang memungkinkan proaktivitas tidak bisa ditiru tanpa mengganti kanal.
3. Pintu masuk yang dipilih adalah **friksi nol saat capture** — untuk menyelamatkan 21% yang hilang di sesi pertama.
4. Kanal Telegram + WhatsApp non-resmi membuat biaya pesan Rp0 di kedua kanal. Ini keunggulan biaya sekaligus risiko kontinuitas — mitigasinya ada di [F12](features/F12-ketahanan-kanal-whatsapp.md).

## Sumber

- [Memoris](https://memoris.id/) — beranda dan halaman fitur
- [WhatsApp Business API Pricing Indonesia 2026 — PayPerWA](https://payperwa.com/blog/whatsapp-business-api-pricing-indonesia-2026)
- [WhatsApp Service Message Pricing Changes — Wati](https://www.wati.io/en/blog/whatsapp-service-message-pricing/)
- [WhatsApp API Pricing Update October 2026 — ChakraHQ](https://chakrahq.com/article/whatsapp-api-pricing-update-service-messages-october-2026/)
- [Harga WhatsApp API Indonesia 2026 — Cekat](https://cekat.ai/en/blog/harga-whatsapp-api-indonesia-2026)
- [AI App Retention Paradox — Creem](https://www.creem.io/blog/ai-app-retention-paradox-churn-2026)
- [AI App Retention Crisis — CryptoRank](https://cryptorank.io/news/feed/ac409-ai-app-retention-churn-data-2026)
- [App Retention Strategies 2026 — Userpilot](https://userpilot.com/blog/app-retention-strategies/)
- [Dola AI Review — Agent Finder](https://agent-finder.co/reviews/dola)
- [10 Best AI Personal Assistants 2026 — Dume.ai](https://www.dume.ai/blog/10-ai-personal-assistants-youll-need-in-2026)
- [Best Personal AI Assistants with Memory — Vellum](https://www.vellum.ai/blog/best-personal-ai-assistants-with-memory)
- [Rental AI Indonesia](https://www.rentalai.id/)
- [Asisten Pribadi AI LihAI — Eraspace](https://eraspace.com/artikel/post/asisten-pribadi-ai-lihai-whatsapp-tawarkan-banyak-keunggulan)
