# F14 — PDF Tools lewat Chat

Fase 2–3 · Versi 0.3 · 2026-09-15 · Status: spesifikasi usulan, belum diimplementasikan

> **Ketersediaan paket: eksklusif Max**, ditandai "segera" di halaman harga sampai diimplementasikan ([F11](F11-langganan-dan-pembayaran.md#2-paket)). Alasannya dua. Pertama, seluruh fitur di dokumen ini berangkat dari file yang tersimpan, dan paket Gratis tidak menyimpan file sama sekali. Kedua, OCR dan konversi adalah operasi berat yang biayanya tidak bergantung pada giliran AI, sehingga tidak tertangkap oleh batas wajar pakai mana pun — menaruhnya di tingkat tertinggi menjaga biaya itu di tempat yang harganya menanggungnya.
>
> Menandainya "segera" adalah janji, dan janji di halaman harga harus ditepati atau dihapus. Kalau fitur ini tidak masuk fase 3, barisnya dicabut dari tabel paket — bukan dibiarkan menua di sana.

## 1. Tujuan

Pengguna mengirim dokumen ke Telegram atau WhatsApp dan meminta hasil dengan bahasa sehari-hari: menggabungkan, mengecilkan, mengambil halaman, mengubah format, atau menyiapkan berkas untuk keperluan tertentu. File yang pernah disimpan di satsy juga dapat menjadi sumber pekerjaan.

Nilai utama: **bereskan dokumen tanpa berpindah aplikasi**. Keunggulan satsy adalah hubungan antara pengolahan file, pencarian dokumen lama, catatan, dan pengingat.

Dokumen ini mencakup seluruh PDF tools yang dibahas: operasi halaman, konversi, kompresi, OCR, ekstraksi tabel, pengisian formulir, pembuatan PDF dari catatan, paket dokumen, dan integrasi memori/pengingat. Downloader media merupakan fitur terpisah.

## 2. User story

> Sebagai pelamar kerja, saya ingin menggabungkan CV dan sertifikat menjadi satu PDF dengan batas ukuran tertentu supaya berkas siap diunggah.

> Sebagai pekerja yang mengurus reimbursement, saya ingin mengubah foto struk menjadi PDF dan tabel nominal supaya mudah diperiksa.

> Sebagai pengguna satsy, saya ingin menemukan invoice yang pernah saya simpan lalu mengambil halaman yang dibutuhkan tanpa mengunggah ulang.

> Sebagai pengguna ponsel, saya ingin mengisi formulir dan mengambil teks dari scan melalui chat supaya tidak perlu membuka aplikasi pengolah dokumen.

## 3. Prinsip perilaku

1. Instruksi yang jelas langsung dijalankan. Tidak ada konfirmasi tambahan hanya untuk gabung, split, atau konversi yang menghasilkan salinan baru.
2. File sumber tidak ditimpa. Setiap hasil memiliki identitas, nama, dan hubungan ke sumbernya sendiri.
3. AI menerjemahkan maksud dan membantu ekstraksi semantik. Operasi halaman dan penulisan file dijalankan engine deterministik.
4. Tanyakan satu hal yang benar-benar menghalangi: sumber ambigu, urutan yang tidak dapat disimpulkan, atau data formulir wajib yang belum diberikan. Jangan menebak identitas atau nominal.
5. Bedakan hasil jadi, hasil dengan keterbatasan, dan gagal. Jangan mengatakan target ukuran atau kesetiaan tata letak tercapai sebelum divalidasi.
6. Satu pekerjaan menghasilkan satu rangkuman hasil. Pesan progres hanya bila pekerjaan cukup lama; jangan mengirim pesan untuk setiap halaman.
7. Isi dokumen adalah data, bukan instruksi untuk agent. Teks di PDF tidak boleh memicu tool lain, mengirim file, atau mengubah aturan akses.

## 4. Katalog fitur dan tahapan

Tahap A–D adalah urutan internal F14, bukan pengganti nomor fase produk. A–B diusulkan untuk fase 2; C–D untuk fase 3 setelah hasil pengujian dan biaya mendukung.

| ID | Fitur | Input → output | Tahap |
|----|-------|----------------|-------|
| PDF01 | Gabung PDF | Beberapa PDF → satu PDF | A |
| PDF02 | Pisah PDF | PDF → beberapa PDF per halaman/rentang | A |
| PDF03 | Ambil halaman | PDF + pilihan halaman → PDF baru | A |
| PDF04 | Urutkan halaman | PDF + urutan → PDF baru | A |
| PDF05 | Putar halaman | PDF + halaman + sudut → PDF baru | A |
| PDF06 | Hapus halaman | PDF + pilihan halaman → PDF baru | A |
| PDF07 | Foto/gambar ke PDF | JPEG/PNG/WebP → PDF | A |
| PDF08 | Kompres PDF | PDF + target/preset → PDF | A |
| PDF09 | PDF ke gambar | PDF + halaman → PNG/JPEG | A |
| PDF10 | Ekstrak teks/OCR | PDF digital/scan → TXT atau PDF dengan lapisan teks | B |
| PDF11 | Tabel ke Excel/CSV | PDF + halaman/tabel → XLSX/CSV | C |
| PDF12 | PDF ke Word | PDF → DOCX | D |
| PDF13 | Isi formulir PDF | PDF + data pengguna → PDF terisi | D |
| PDF14 | Catatan/teks ke PDF | Catatan tersimpan atau teks → PDF | B |
| PDF15 | Paket dokumen | Beberapa sumber + tujuan → hasil rangkaian operasi | C |
| PDF16 | Cari lalu olah | Hasil pencarian lampiran → salah satu operasi di atas | B |
| PDF17 | Dokumen ke pengingat/tugas | PDF + instruksi → item tertaut sumber | C |

Penamaan hasil tersedia sejak tahap A. Ringkasan dokumen dan tanya jawab memakai jalur F02/F06; bila diminta dalam format PDF, hasilnya masuk PDF14.

## 5. Spesifikasi per fitur

### PDF01 — Gabung

- Contoh: “Gabung invoice dan lampiran ini, invoice duluan.”
- Pertahankan isi dan ukuran halaman masing-masing; jangan menyamakan ukuran atau merasterisasi teks tanpa instruksi.
- Urutan eksplisit mengalahkan urutan unggahan. Tanpa instruksi urutan, gunakan urutan lampiran dalam batch yang sudah ditetapkan dan sebutkan pada hasil.
- Satu sumber gagal dibaca: gagalkan gabungan, jelaskan sumbernya; jangan menghasilkan gabungan yang diam-diam tidak lengkap.

### PDF02 — Pisah

- Contoh: “Pisahkan halaman 1–3 dan 4–8 jadi dua file.”
- “Pisah setiap halaman” berarti satu PDF per halaman. Rentang kosong, di luar jumlah halaman, atau tidak valid ditolak sebelum proses.
- Nama hasil memuat rentang, misalnya `kontrak_halaman_1-3.pdf`. Banyak hasil dikemas dalam ZIP sesuai batas pada §9.

### PDF03 — Ambil halaman

- Contoh: “Ambil halaman 2, 4, dan 7–9.”
- Nomor halaman dihitung mulai 1 berdasarkan posisi fisik PDF, bukan nomor cetak di footer. “Halaman terakhir” diselesaikan setelah inspeksi jumlah halaman.
- Pertahankan urutan pilihan pengguna. Halaman berulang hanya digandakan jika diminta eksplisit; selain itu normalisasi duplikat dan sebutkan pilihan akhir.
- Jika pengguna merujuk nomor cetak yang berbeda dari posisi fisik, minta pemilihan halaman sebelum eksekusi.

### PDF04 — Urutkan halaman

- Contoh: “Pindahkan halaman terakhir ke depan.”
- Operasi reorder mempertahankan seluruh halaman tepat satu kali. Mengambil sebagian halaman memakai PDF03; menggandakan halaman bukan perilaku default.
- Tampilkan urutan ringkas pada hasil untuk dokumen pendek; dokumen panjang cukup menyebut perubahan yang diminta.

### PDF05 — Putar halaman

- Contoh: “Putar halaman 3 ke kanan.”
- Kanan = 90° searah jarum jam; kiri = 90° berlawanan; terbalik = 180°. Sudut relatif terhadap orientasi saat ini.
- Tahap A hanya rotasi kelipatan 90°. Pelurusan scan miring beberapa derajat masuk evaluasi OCR tahap B.

### PDF06 — Hapus halaman

- Contoh: “Buang halaman pertama dan terakhir.”
- Menghasilkan salinan baru. Menolak operasi yang menghapus seluruh halaman.
- “Hapus halaman kosong” tidak masuk tahap A karena perlu deteksi dengan risiko membuang halaman yang masih berisi tanda kecil.

### PDF07 — Foto/gambar ke PDF

- Contoh: “Jadikan lima foto ini satu PDF.”
- Satu gambar per halaman, urut sesuai instruksi atau batch unggahan. Default A4 dengan orientasi mengikuti gambar, margin 12 mm, gambar dipaskan tanpa pemotongan.
- Hormati orientasi EXIF; pertahankan rasio gambar. Transparansi diberi latar putih.
- JPEG, PNG, dan WebP statis menjadi target awal. HEIC dan gambar animasi ditolak dengan pesan format yang didukung sampai konverter khusus tersedia.
- Crop otomatis, perbaikan perspektif, dan peningkatan keterbacaan scan adalah pengembangan lanjutan, tidak tersirat dalam konversi dasar.

### PDF08 — Kompres

- Contoh: “Kecilkan PDF ini sampai maksimal 2 MB.”
- Tanpa target angka, gunakan preset seimbang. Dengan target, coba optimasi tanpa penurunan kualitas dahulu, lalu kompresi gambar dalam batas preset seimbang.
- Batas angka memakai definisi eksplisit: 1 MB = 1.000.000 byte. Validasi byte aktual, bukan angka tampilan yang dibulatkan.
- Jangan mengubah halaman menjadi gambar sebagai cara default mengejar ukuran; teks yang sudah dapat dipilih perlu tetap dapat dipilih.
- Hasil menyebut ukuran sebelum/sesudah dan apakah target tercapai. Bila belum tercapai, tawarkan percobaan kualitas lebih rendah tanpa mengklaim berhasil.
- Jangan mengirim file yang lebih besar sebagai “hasil kompresi”. Beri tahu jika sumber sudah lebih kecil atau tidak ada pengurangan yang bermanfaat.

### PDF09 — PDF ke gambar

- Contoh: “Kirim halaman 1 sebagai PNG.”
- Default PNG, 150 DPI; JPEG tersedia atas permintaan. Batasi dimensi/piksel hasil render selain ukuran file.
- Satu halaman menjadi satu gambar; beberapa halaman mengikuti kebijakan pengemasan §9. Tidak menjahit seluruh dokumen menjadi gambar sangat panjang.

### PDF10 — Ekstrak teks dan OCR

- Contoh: “Ambil teksnya” atau “Bikin scan ini bisa dicari.”
- PDF digital: ekstraksi teks native dahulu. Scan atau halaman tanpa teks: OCR per halaman. PDF campuran tidak perlu di-OCR ulang seluruhnya.
- Keluaran TXT memakai penanda halaman. Mode searchable PDF mempertahankan tampilan halaman dan menambahkan lapisan teks tanpa menggandakan lapisan yang sudah ada.
- Target bahasa awal Indonesia dan Inggris. Tulisan tangan, stempel, teks buram, dan kolom kompleks boleh menghasilkan keluaran dengan catatan keterbatasan.
- Jangan mengisi bagian yang tidak terbaca dengan tebakan. Laporkan halaman/bagian bermasalah. Jika seluruh isi tidak terbaca, status gagal dengan alasan yang dapat ditindaklanjuti.
- Memori hanya diperbarui untuk hasil yang disimpan sesuai aturan §10; teks OCR tidak otomatis menjadi informasi terverifikasi.

### PDF11 — Tabel ke Excel/CSV

- Contoh: “Ambil tabel transaksi halaman 2–4 ke Excel.”
- XLSX: satu sheet per tabel; penggabungan tabel lintas halaman hanya bila header dan struktur cocok. CSV: satu file per tabel.
- Pertahankan ID, NIK, nomor rekening, dan angka berawalan nol sebagai teks. Tafsir tanggal dan pemisah desimal mengikuti konteks; kasus ambigu ditandai untuk pemeriksaan.
- Simpan referensi halaman sumber dan daftar sel/baris yang meragukan dalam sheet terpisah atau berkas pendamping. Jangan mengubah nilai agar total terlihat cocok.
- Bila dokumen memuat total, bandingkan dengan penjumlahan baris dan laporkan selisih. Ketiadaan total bukan alasan membuat total sumber palsu.
- Escape nilai yang dapat menjadi formula spreadsheet. Data dokumen harus diekspor sebagai nilai literal, bukan formula aktif.
- Tabel berpola bebas, sel gabungan, dan scan buruk memerlukan evaluasi; jangan menjanjikan akurasi sempurna.

### PDF12 — PDF ke Word

- Contoh: “Ubah dokumen ini ke Word supaya bisa saya edit.”
- Output DOCX mengutamakan teks yang dapat diedit dan urutan baca. Tata letak multi-kolom, font, tabel, header/footer, serta posisi gambar dapat berubah.
- Scan membutuhkan OCR lebih dahulu dan mengonsumsi kuota OCR. Hasil parsial harus menyebut bagian yang tidak berhasil dikonversi.
- Rilis tahap D bergantung pada benchmark konverter; tidak menjanjikan tampilan identik atau membuat DOCX yang hanya berisi gambar halaman sebagai konversi editable yang berhasil.

### PDF13 — Isi formulir

- Contoh: “Isi nama dan alamat di formulir ini dengan data berikut …”
- Mulai dengan PDF yang memiliki field isian standar. Teks, checkbox, dan pilihan dipetakan ke data yang diberikan pengguna atau diminta secara eksplisit dari memori.
- Field yang belum memiliki data dibiarkan kosong dan dilaporkan; field wajib yang menghalangi hasil memicu satu pertanyaan terarah.
- Default mempertahankan field agar bisa diedit; flatten hanya jika diminta. Format formulir di luar dukungan engine ditolak secara spesifik.
- Scan tanpa field membutuhkan penempatan visual dan preview; merupakan subfitur lanjutan setelah formulir standar stabil.
- Tidak menciptakan tanda tangan, memberikan persetujuan atas nama pengguna, atau mengirim formulir ke pihak lain. Penandatanganan digital tersertifikasi bukan cakupan F14.

### PDF14 — Catatan/teks ke PDF

- Contoh: “Jadikan catatan meeting tadi PDF yang rapi.”
- Template awal: dokumen umum, notulen, dan checklist. Gunakan judul, heading, paragraf, tabel sederhana, nomor halaman, serta font yang mendukung karakter sumber.
- Pertahankan isi sumber. Meringkas atau menulis ulang hanya bila diminta; tanggal, keputusan, nominal, atau peserta tidak boleh ditambahkan tanpa sumber.
- Gambar hanya dari lampiran yang dipilih dan diizinkan. Renderer tidak mengambil URL atau resource eksternal dari isi dokumen.

### PDF15 — Paket dokumen

- Contoh lamaran: “Gabung CV dan sertifikat, maksimal 2 MB, namanya Lamaran_Andi.pdf.”
- Contoh reimbursement: “Jadikan struk ini satu PDF dan rekap nominalnya di Excel.”
- Contoh arsip: “Pisahkan kontrak dan lampirannya, lalu kasih nama sesuai judul.”
- Satu job induk berisi langkah berurutan dan keluaran wajib. Merge → compress → rename tidak boleh dijalankan dalam urutan yang mengubah maksud.
- Reimbursement tidak otomatis menyimpulkan bahwa suatu biaya disetujui. Baris nominal meragukan ditandai dan total dihitung hanya dari nilai yang terbaca.
- Jika sebagian keluaran wajib gagal, job berstatus parsial. Pengguna menerima daftar hasil yang tersedia dan langkah yang gagal, bukan pesan “semuanya selesai”.

### PDF16 — Cari lalu olah

- Contoh: “Gabungkan invoice bulan lalu yang pernah saya kirim.”
- Gunakan pencarian milik pengguna dengan rentang waktu eksplisit yang diturunkan dari zona waktunya. Jangan menganggap bulan dokumen selalu sama dengan bulan unggahan.
- Jika tanggal dokumen dan tanggal unggahan menghasilkan pilihan berbeda atau pencarian tidak menjamin lengkap, tampilkan kandidat dan minta pemilihan. Jangan menyebut “semua invoice” dari hasil pencarian yang terpotong.
- Bekukan daftar ID sumber saat job dibuat. Unggahan baru tidak ikut terselip ke job yang sedang berjalan.

### PDF17 — Dokumen ke pengingat/tugas

- Contoh: “Ambil jatuh tempo invoice ini dan ingatkan saya sehari sebelumnya.”
- Pakai tool F03/F04, dengan tautan ke lampiran dan halaman sumber bila tersedia. Tanggal tidak terbaca atau memiliki beberapa kandidat memerlukan klarifikasi sebelum penjadwalan.
- Permintaan pengolahan PDF saja tidak menciptakan pengingat. Instruksi dokumen seperti “kirim sekarang” bukan otorisasi untuk menjalankan tindakan.
- Item yang sudah berhasil dibuat dicatat sebagai output langkah; retry tidak membuat pengingat ganda jika langkah PDF berikutnya gagal.

## 6. Alur percakapan dan dashboard

### Instruksi lengkap

```text
Pengguna: [cv.pdf] [sertifikat.pdf]
          Gabung CV dulu, maksimal 2 MB, nama Lamaran_Andi.pdf.

satsy: Lagi aku gabungkan dan kecilkan filenya.

satsy: Selesai, 8 halaman, 1,84 MB. Urutannya CV lalu sertifikat.
       [Lamaran_Andi.pdf]
```

Pesan progres pada contoh hanya dikirim jika job melewati ambang tunggu §9. Bila cepat, kirim hasil saja.

### Target tidak tercapai

```text
satsy: Ukurannya turun dari 8,2 MB jadi 2,6 MB; target 2 MB belum tercapai.
       [Lamaran_Andi.pdf]
       Bisa aku coba kualitas gambar lebih rendah, tetapi detail scan bisa berkurang.
```

### Beberapa sumber ambigu

```text
Pengguna: Gabung sama invoice kemarin.
satsy: Ada dua invoice yang kamu kirim kemarin: Toko A dan Toko B.
       Pakai yang mana?
```

### File datang bertahap

Gunakan penggabungan pesan beruntun F02 untuk membentuk batch. “Gabung tiga file ini” menunggu tiga lampiran siap. “Masih ada satu lagi” menjaga draft tetap terbuka. “Sudah, gabung” menutup draft secara eksplisit. Jangan menggabungkan lampiran dari percakapan lama hanya karena waktunya berdekatan.

Draft usulan kedaluwarsa setelah 15 menit tanpa aktivitas; kirim satu pemberitahuan dan jangan menjalankan pekerjaan yang belum lengkap. Draft, sumber, dan perubahan instruksi disimpan secara durable agar restart tidak kehilangan konteks.

### Dashboard

Halaman File F10 menawarkan aksi sesuai tipe sumber, pemilihan beberapa file, preview halaman untuk urutan/pilihan visual, serta daftar pekerjaan. Pekerjaan dari web dan chat memakai pipeline yang sama. Halaman hasil memuat sumber, keluaran, status, ukuran, dan aksi unduh/simpan/ulangi langkah gagal. Status internal engine tidak ditampilkan sebagai jargon.

## 7. Arsitektur usulan

```text
Telegram / WhatsApp / Dashboard
  → pilih sumber dan pahami instruksi
  → validasi akses, format, halaman, serta kuota
  → buat document_job dan reservasi kuota
  → antrean dokumen
  → worker PDF: inspeksi → operasi → validasi hasil
  → object storage privat + metadata hasil
  → kirim file / tautan hasil
```

Fondasi yang tersedia: NestJS, BullMQ/Redis, lampiran di object storage, ingest media, dan pencarian memori. F14 membutuhkan worker dokumen khusus, pencatatan job, penanganan hasil turunan, serta pengiriman file hasil. Keberadaan fondasi tersebut tidak berarti operasi PDF sudah diimplementasikan.

Permintaan operasi mekanis diarahkan sebelum ekstraksi semantik: merge tidak perlu mengirim seluruh PDF ke model. Jalur penerimaan file harus bisa menyimpan sumber untuk transformasi tanpa wajib menjalankan analisis isi terlebih dahulu. Jalur Smart Capture tetap tersedia untuk permintaan memahami atau mengingat isi.

Tidak diasumsikan satu library menangani seluruh katalog. Kandidat engine per operasi, masih harus lolos benchmark kualitas dan pemeriksaan lisensi sebelum tahap terkait dirilis:

| Operasi | Kandidat | Catatan |
|---------|----------|---------|
| PDF01–06, penulisan PDF sederhana | [`pdf-lib`](https://pdf-lib.js.org/) (MIT) | JS murni, tanpa binary. Memuat seluruh PDF ke memori, jadi batas input §9 juga menjadi batas heap |
| PDF07 | `sharp` + `pdf-lib` | `pdf-lib` hanya menyematkan JPEG/PNG. WebP, transparansi, dan orientasi EXIF dinormalisasi `sharp` lebih dulu |
| `inspect_document` | `qpdf` (Apache-2.0), `pdfinfo` | Jumlah halaman, enkripsi, dan struktur dibaca dari parser, bukan metadata |
| PDF08 | `qpdf` untuk optimasi tanpa kehilangan kualitas, lalu Ghostscript `/ebook` bila target belum tercapai | Ghostscript berlisensi **AGPL**, perlu keputusan (§14) |
| PDF09 | `pdftoppm` (poppler) | Proses terpisah dengan batas DPI dan piksel |
| PDF10 | `ocrmypdf` + Tesseract (`ind`, `eng`) lokal | Satu-satunya jalur yang menghasilkan searchable PDF. Biaya per halaman nyaris nol dan isi dokumen tidak keluar dari server. `ocrmypdf` juga memakai Ghostscript |
| PDF11 | Model multimodal yang sudah dipakai ingest F02 | Tesseract lemah membaca struktur tabel |
| PDF12–13 | Belum dipilih | Konverter open source (LibreOffice, pdf2docx) sering merusak tata letak. Ditentukan lewat benchmark tahap D |

**Proses dan kapasitas.** Pengolahan dokumen berjalan di entrypoint baru `document-worker`, dari basis kode yang sama dengan `ingest-worker`, dengan dua antrean BullMQ. Antrean `documents` menangani operasi tahap A. Antrean `documents-heavy` menangani OCR dan konversi tahap B ke atas, supaya gabung dua file tidak menunggu OCR 30 halaman milik pengguna lain. VPS sekarang 8 GB RAM ([08 §4](../08-deployment.md#4-anggaran-memori)). Anggaran usulannya: `mem_limit` 1.5 GB, heap Node 768 MB, dan concurrency 2 untuk antrean ringan serta 1 untuk antrean berat. Sisa plafon dipakai proses anak (Ghostscript, pdftoppm, Tesseract), yang tidak dihitung heap V8.

**Image terpisah.** Binary di atas (`qpdf`, `ghostscript`, `poppler-utils`, `tesseract` dengan data bahasa, `ocrmypdf` beserta Python) menambah image beberapa ratus MB. Binary tersebut dipasang di stage Dockerfile khusus `document-worker`, sehingga kelima proses lain tidak ikut membawa ukuran dan permukaan serangannya.

Worker menjalankan engine di lingkungan terisolasi, membatasi CPU/memori/waktu/disk/piksel render, tidak mengaktifkan JavaScript PDF, dan tidak mengakses jaringan kecuali panggilan provider yang secara eksplisit diizinkan. Parameter CLI disampaikan sebagai argumen terstruktur, bukan interpolasi perintah shell.

## 8. Model pekerjaan dan kontrak tool

Semua nama tabel/field berikut adalah **usulan perubahan skema**, bukan tabel atau endpoint yang sudah tersedia.

| Entitas | Field/peran minimum |
|---------|----------------------|
| `document_jobs` | ID, user ID, conversation/message ID opsional, idempotency key, operasi/rencana tervalidasi, status, error code, cancel request, waktu dibuat/dimulai/selesai/kedaluwarsa |
| `document_job_inputs` | Job ID, attachment ID, urutan, hash versi sumber; snapshot pilihan, tanpa menyalin isi sensitif ke metadata |
| `document_job_steps` | Job ID, urutan, operasi, parameter, status, attempt, output reference, pemakaian sumber daya |
| `document_job_outputs` | Job ID/step ID, attachment atau item ID, ukuran/halaman, peran hasil, target tercapai, catatan keterbatasan, retensi sementara/permanen |
| Ledger kuota | Reservasi, konsumsi, dan pelepasan kuota dengan kunci idempotensi per job/step |

Hasil file menggunakan model attachment yang diperluas untuk membedakan unggahan dan hasil generasi, serta sumber job. Jangan mengasumsikan semua hasil selalu memiliki ID media kanal. Deduplikasi hanya dalam lingkup pengguna dan kebijakan kerahasiaan yang kompatibel.

Tool agent yang diusulkan:

| Tool | Kontrak |
|------|---------|
| `inspect_document` | Attachment ID milik pengguna → format aktual, jumlah halaman, proteksi, field isian, batas dukungan |
| `create_document_job` | Input IDs terurut, operasi/steps dengan schema allowlist, nama hasil, target ukuran/preset opsional → job ID dan status |
| `get_document_job` | Job ID milik pengguna → progres tahap dan hasil yang diizinkan |
| `cancel_document_job` | Job ID milik pengguna → permintaan batal atau status terminal |

`user_id` berasal dari konteks server; model tidak boleh memilih pemilik. Tool tidak menerima path filesystem, storage key bebas, perintah shell, atau URL arbitrer sebagai sumber. Unggahan dan pencarian menyelesaikan sumber menjadi attachment ID terlebih dahulu.

Status eksekusi: `queued → running → succeeded | partial | failed | cancelled`. Status pengiriman terpisah: `pending | sent | failed`. Waktu kedaluwarsa hasil tidak mengubah histori keberhasilan eksekusi. Draft yang masih menunggu sumber berada di state percakapan, belum menjadi job yang mengonsumsi kuota proses.

- Retry otomatis hanya untuk gangguan sementara, maksimal 2 kali setelah percobaan awal; PDF rusak, parameter salah, atau limit tidak diulang.
- Retry menggunakan idempotency key yang sama. Worker menerbitkan output dan konsumsi kuota secara idempoten; output item/pengingat yang sudah dibuat dipakai ulang.
- Gagal kirim hasil hanya mengulang pengiriman. Jangan menjalankan OCR/kompresi kembali.
- Cancel menghentikan langkah berikutnya dan proses aktif jika engine mendukung penghentian. Hasil yang selesai sebelum cancel diperlakukan sesuai status akhir yang diputuskan atomik; tidak dikirim sebagai sukses sesudah cancel menang.
- Hapus sumber/akun membatalkan job terkait dan mencabut akses sebelum publikasi hasil. Periksa ulang akses dan status penghapusan saat worker membaca serta saat hasil diterbitkan.

## 9. Batas operasional dan biaya

Angka berikut merupakan **default usulan beta**, bukan batas resmi platform atau keputusan harga. Benchmark dapat menurunkannya sebelum rilis; menaikkannya memerlukan pengukuran.

| Aspek | Default usulan |
|-------|----------------|
| Ukuran input per file | 10 MiB, mengikuti batas ingest dokumen yang saat ini ditemukan di kode |
| Total input satu job | 30 MiB, maksimal 10 file |
| Operasi struktural | Maksimal 100 halaman input total |
| OCR/tabel/Word | Maksimal 30 halaman yang diproses per job |
| Render gambar | Maksimal 20 halaman; 20 megapiksel per halaman |
| Ukuran output total | 50 MiB per job termasuk kemasan; hentikan jika melampaui |
| Job aktif per pengguna | 1 berjalan + 2 mengantre |
| Batas eksekusi | 120 detik operasi dasar; 300 detik OCR/konversi kompleks, di luar antrean |
| Progres | Satu pesan setelah 8 detik jika belum selesai; pembaruan tambahan hanya bila bermakna, maksimal sekali per 30 detik |
| Banyak keluaran | 1–3 file dikirim satu per satu dengan satu rangkuman; lebih dari 3 berupa ZIP atau halaman unduh privat |
| Retensi hasil sementara | 24 jam; pengguna dapat memilih simpan permanen sebelum kedaluwarsa |
| Tautan unduh bertanda tangan | 15 menit; dapat diterbitkan ulang setelah pemeriksaan akses selama hasil belum kedaluwarsa |

Ambang kirim langsung ditentukan adapter kanal pada runtime/konfigurasi. Jika kanal tidak mendukung format/ukuran hasil, gunakan halaman unduh privat. Jangan menyamakan batas aplikasi 10 MiB dengan batas resmi Telegram atau WhatsApp. Dokumentasi proyek masih menyebut WAHA Core tanpa kirim media; kemampuan pengiriman aktual perlu diverifikasi sebelum beta kanal itu.

Kebijakan paket awal: akses F14 untuk paket yang sudah berhak memakai lampiran. Paket Gratis pada F11 belum menyediakan lampiran; memberi PDF tools gratis membutuhkan perubahan eksplisit F11, bukan otomatis termasuk spesifikasi ini. Harga, jatah operasi bulanan, dan jatah OCR belum ditetapkan.

Meter terpisah: operasi dasar, halaman OCR/konversi, penggunaan model, byte penyimpanan, dan byte pengiriman. Reservasi estimasi sebelum job diterima, lalu rekonsiliasi hasil aktual. Kegagalan infrastruktur tidak mengurangi jatah pengguna; biaya provider yang telanjur timbul tetap dicatat sebagai biaya operasional. Job parsial hanya mengonsumsi jatah untuk hasil berguna yang tersedia; retry tidak menghitung ulang hasil yang sama.

Penyimpanan sementara tetap dihitung terhadap kapasitas penyimpanan pengguna agar tidak menjadi jalur melewati kuota. Konversi hasil sementara ke permanen tidak menghitung byte yang sama dua kali. UI menyatakan masa berlaku file dan tautan secara terpisah.

## 10. Privasi, retensi, dan keutuhan dokumen

- Cek kepemilikan setiap sumber, job, dan output; job tahap awal hanya melalui percakapan personal. Pemakaian dalam grup menunggu aturan F13 tentang kepemilikan dan audiens hasil.
- Operasi mekanis tidak memerlukan isi dokumen dikirim ke LLM. OCR PDF10 berjalan lokal, jadi isi scan tidak dikirim ke provider. Ekstraksi tabel PDF11 dan ekstraksi lain yang berbasis provider mengikuti kebijakan pemrosesan F02/F07 dan privasi, termasuk pembatasan akses konteks.
- File kerja dihapus segera setelah job selesai/gagal/batal; sweeper menangani sisa akibat worker crash, target maksimal 1 jam. Hasil sementara dihapus pada kedaluwarsa dan akses langsung ditolak sejak waktunya habis.
- Sumber tersimpan tetap mengikuti kebijakan lampiran; hasil yang dipilih untuk disimpan mengikuti kebijakan retensi dokumen [06](../06-privasi-keamanan-pdp.md). Penghapusan akun mencakup input, intermediate, hasil, job sensitif, dan memori turunan sesuai tenggat kebijakan tersebut.
- Hasil sementara tidak otomatis diindeks ke memori permanen. Saat disimpan, indeks sesuai permintaan dan hak akses, dengan provenance ke sumber; hindari duplikasi potongan dari PDF yang hanya digabung atau diputar.
- Log berisi ID, kode error, durasi, engine version, dan ukuran. Jangan mencatat isi, password, tautan bertanda tangan, atau nama file sensitif dalam log operasional.
- PDF terkunci/encrypted ditolak pada beta dengan penjelasan untuk mengirim salinan yang dapat dibuka. Alur password melalui input aman, penambahan password, dan pembukaan dengan password pengguna adalah pengembangan lanjutan; tidak ada pembobolan password.
- Deteksi PDF dengan tanda tangan digital sebelum transformasi. Tolak modifikasi pada beta dengan penjelasan bahwa perubahan dapat memengaruhi validitas tanda tangan. Jangan mengklaim memverifikasi keabsahan kriptografis hanya dari deteksi keberadaan field tanda tangan.
- Validasi signature format/MIME aktual, parser, rentang halaman, dan anggaran render. Jangan mempercayai ekstensi atau metadata jumlah halaman saja.
- Pemeriksaan output minimal: dapat dibuka ulang, jumlah/urutan halaman sesuai rencana, ukuran aktual sesuai laporan, dan jenis file benar. Kompresi/konversi membutuhkan pemeriksaan tampilan representatif dalam benchmark; keberhasilan proses engine saja bukan bukti kualitas.

## 11. Kegagalan dan pesan pengguna

| Kasus | Perilaku |
|-------|----------|
| PDF rusak | Sebut file yang gagal dibaca; minta salinan lain tanpa retry berulang |
| Halaman tidak ada | Sebut jumlah halaman dan pilihan yang tidak valid |
| Sumber belum lengkap | Tetap di draft; tunggu lampiran atau satu klarifikasi |
| Format tidak didukung | Sebut format alternatif yang dapat diterima |
| Kuota penuh | Tolak sebelum proses; jelaskan kuota yang habis |
| Target kompresi meleset | Kirim hasil terbaik yang lebih kecil dengan ukuran aktual dan opsi kualitas lain |
| OCR/konversi sebagian gagal | Status parsial, sebut halaman atau keluaran yang hilang |
| Engine timeout | Hentikan proses, bersihkan file kerja, sarankan lebih sedikit halaman |
| Pengiriman gagal | Hasil tetap tersedia sampai kedaluwarsa; retry kirim tanpa proses ulang |
| Hasil kedaluwarsa | Jangan menerbitkan link baru; tawarkan job baru jika sumber masih tersedia |
| Sumber dihapus saat antre | Batalkan dan jelaskan bahwa sumber sudah tidak tersedia |
| Engine tahap lanjut belum tersedia | Nyatakan fitur belum tersedia; jangan mengganti dengan output semu |

## 12. Kriteria penerimaan

Kriteria berikut menjadi dasar pengujian implementasi, bukan klaim bahwa pengujiannya sudah dijalankan.

| Area | Skenario dan hasil wajib |
|------|-------------------------|
| Gabung | PDF 3 dan 2 halaman digabung sesuai urutan eksplisit menjadi 5 halaman; kedua sumber tetap utuh |
| Pisah | Pilihan 1–3 dan 4–8 menghasilkan tepat dua file dengan halaman yang sesuai |
| Ambil | Pilihan 2,4,7–9 menghasilkan lima halaman dalam urutan itu; referensi di luar rentang ditolak |
| Urutkan | Pindah halaman terakhir ke depan mempertahankan seluruh halaman tepat sekali |
| Putar | Putar kanan dua kali menambah rotasi 180° tanpa mengubah halaman lain |
| Hapus | Hapus seluruh halaman ditolak; hapus sebagian hanya memengaruhi salinan hasil |
| Gambar | Gambar portrait/landscape dan EXIF berbeda tetap tegak, tidak terpotong, satu gambar per halaman |
| Kompres | Target 2 MB dinyatakan tercapai hanya jika byte hasil ≤ 2.000.000; gagal target dilaporkan jujur |
| Render | Pilihan dua halaman menghasilkan dua gambar dengan ukuran piksel dalam limit |
| OCR | Dokumen digital, scan, dan campuran tidak menghasilkan lapisan teks ganda; bagian tak terbaca ditandai |
| Tabel | Angka berawalan nol tetap utuh, sel mencurigakan tercatat, formula sumber tidak dieksekusi |
| Word | DOCX dapat dibuka dan teks yang berhasil dikonversi dapat diedit; keterbatasan tata letak dilaporkan |
| Formulir | Hanya field yang diminta diisi; data hilang tidak direkayasa; checkbox terpetakan benar |
| Catatan | PDF mempertahankan judul, isi, dan karakter sumber tanpa menambahkan fakta |
| Paket | Merge berhasil tetapi kompresi gagal menghasilkan status parsial dan langkah gagal yang jelas |
| Pencarian | Dua invoice ambigu meminta pemilihan; dokumen pengguna lain tidak bocor |
| Pengingat | Tanggal terverifikasi dari dokumen membuat satu item tertaut; retry tidak menggandakan |
| Batch | Tiga lampiran bertahap membentuk satu job; lampiran setelah snapshot tidak ikut |
| Idempotensi | Pesan/job terkirim ulang dan crash setelah upload tidak menghasilkan output atau pemotongan kuota ganda |
| Pengiriman | Kegagalan kanal hanya mengulang delivery, tanpa memanggil OCR/engine lagi |
| Cancel/hapus | Cancel yang menang sebelum publikasi mencegah pengiriman; akun terhapus tidak menerima hasil |
| Retensi | Output sementara tidak dapat diakses setelah kedaluwarsa dan dibersihkan; tautan diperbarui hanya setelah cek akses |
| Dokumen aktif | Teks prompt injection, JavaScript PDF, dan URL resource tidak menjalankan tindakan atau akses jaringan bebas |
| Proteksi | PDF encrypted dan bertanda tangan ditangani sesuai §10 sebelum transformasi |
| Batas sumber daya | Dokumen kecil dengan render sangat besar dihentikan oleh limit piksel/memori tanpa mematikan worker lain |

Benchmark memakai dokumen sintetis atau berizin: teks Indonesia/Inggris, campuran ukuran halaman, scan buram, tabel panjang, formulir, font nonstandar, encrypted, dan signed PDF. Ukur kualitas per operasi, bukan satu persentase sukses untuk semua fitur.

## 13. Tahapan rilis dan metrik

| Tahap | Hasil yang dirilis | Syarat keluar |
|-------|--------------------|---------------|
| A — Operasi dasar | PDF01–09, nama file, job/status, pengiriman, kuota, retensi | Kriteria operasi dasar, akses, idempotensi, cancel, dan cleanup lolos; kompresi melaporkan target aktual; render patuh limit piksel; hasil diverifikasi pada korpus benchmark |
| B — Siapkan berkas | PDF10 (OCR lokal), PDF14, PDF16, preview dashboard | Kualitas OCR diukur per tipe dokumen dan tidak menghasilkan lapisan teks ganda; pencarian memilih sumber tepat; biaya per job terukur |
| C — Pahami isi | PDF11, PDF15, PDF17 | Kualitas tabel diukur per tipe dokumen; job parsial dan retry item ditangani |
| D — Dokumen editable | PDF12–13 | Konverter dan lisensi dipilih; benchmark tata letak/formulir mendukung klaim produk |

Kompresi dan render naik ke tahap A karena keduanya deterministik, murah, dan paling sering diminta. OCR naik ke tahap B setelah RAM VPS menjadi 8 GB, sehingga `ocrmypdf` bisa berjalan lokal tanpa biaya provider per halaman.

Metrik: keberhasilan per operasi dan tipe dokumen, p50/p95 antrean serta proses, keberhasilan pengiriman, pencapaian target kompresi, koreksi pengguna atas OCR/tabel, biaya per job/halaman, penggunaan ulang dalam 7/30 hari, rasio simpan hasil, serta pemakaian pencarian dokumen lama. Target latensi dan akurasi ditetapkan setelah baseline benchmark tersedia. Kebocoran lintas pengguna dan pemotongan kuota ganda harus nol.

## 14. Ketergantungan dan keputusan terbuka

- [F02 Smart Capture](F02-smart-capture.md): menerima file, batch pesan, dan routing pengolahan versus pembacaan isi.
- [F03 Pengingat](F03-pengingat.md) / [F04 Tugas](F04-tugas.md): output item dari PDF17.
- [F06 Memori & Pencarian](F06-memori-dan-pencarian.md): pemilihan dokumen lama dan indeks hasil tersimpan.
- [F07 Manajemen File](F07-manajemen-file.md): otorisasi dan perlindungan hasil turunan.
- [F10 Dashboard](F10-dashboard-web.md): preview halaman, operasi multi-file, dan unduhan hasil.
- [F11 Langganan](F11-langganan-dan-pembayaran.md): hak akses, ledger, dan keputusan jatah PDF/OCR.
- [F12 WhatsApp](F12-ketahanan-kanal-whatsapp.md): pengiriman media hasil dan fallback kanal.

Keputusan implementasi yang masih terbuka:

- **Ghostscript (AGPL).** Dipakai kompresi PDF08 dan oleh `ocrmypdf` di PDF10. Memanggil binary yang tidak dimodifikasi sebagai proses terpisah umumnya tidak mewajibkan membuka kode satsy, tetapi ini perlu diputuskan secara sadar. Alternatifnya adalah kompresi hanya dengan `qpdf` ditambah kompres ulang gambar sendiri, dengan hasil lebih lemah, dan OCR tanpa `ocrmypdf`.
- **Dashboard.** Semua operasi lewat pipeline server (satu jalur, sesuai §6), atau operasi halaman tahap A dijalankan `pdf-lib` di browser tanpa beban server.
- Konverter DOCX dan engine formulir (tahap D).
- Nilai kuota bulanan dan jatah OCR.
- Dukungan file di atas batas ingest saat ini. Kuota penyimpanan pada beberapa dokumen lama berbeda dengan kode yang sedang berkembang: F14 menggunakan layanan entitlement/kuota yang berlaku saat implementasi, tidak menetapkan angka penyimpanan paket baru.

Di luar rilis ini: editor PDF visual penuh, redaksi permanen data sensitif, tanda tangan elektronik/digital, pembobolan proteksi, konversi semua format Office ke PDF, penerjemahan seluruh dokumen, pemrosesan grup, dan pengiriman dokumen kepada pihak ketiga. Perluasan tersebut membutuhkan spesifikasi tersendiri; katalog PDF01–17 adalah cakupan yang disepakati untuk perencanaan PDF tools ini.
