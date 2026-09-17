# Keuangan Satsy v2 — riset dan usulan produk

Tanggal: 17 September 2026  
Status: proposal untuk diskusi; belum menjadi keputusan implementasi.

## Arah produk

Asumsi: pengguna utama adalah individu yang memakai Satsy untuk mencatat dan
mengatur keseharian melalui chat dan dashboard. Dokumen F15 mendukung asumsi ini.
Jika sasaran beralih ke UMKM atau keuangan keluarga bersama, kebutuhan datanya
perlu dirancang ulang sebelum implementasi.

Usulan: asisten keuangan harian dengan tiga pekerjaan utama: mencatat dengan
cepat, memahami sisa budget, dan menindaklanjuti tagihan. Keunggulan Satsy ada
pada kesinambungan chat, catatan, dan pengingat. Dashboard menjadi tempat
meninjau dan merencanakan.

## Audit implementasi

Audit ini berupa pembacaan kode dan spesifikasi, bukan pengujian aplikasi aktif.
Dokumen lama menjelaskan tujuan; keberadaan fitur di dokumen tidak dianggap
sebagai bukti bahwa alurnya sudah berjalan.

| Area | Bukti kode saat audit | Implikasi |
| --- | --- | --- |
| Transaksi | CRUD, kategori, sumber pembayaran, soft delete | Pertahankan fondasi dan data |
| Laporan | Agregasi API, timeline, kategori, periode, CSV | Pertahankan sebagai halaman analisis |
| Budget | CRUD total/per kategori dan progress | Perbaiki semantik periode sebelum diperluas |
| Chat | Tool `create_financial_transaction` terdaftar | Fondasi capture ada; alur kanal tetap perlu verifikasi end-to-end |
| Review | Enum `needs_review` tersedia; service create selalu `confirmed`, confidence 1 | Status belum menjadi alur review lengkap |
| Tagihan dan notifikasi | Spec merencanakan tagihan; entity budget notification ada | Pencarian kode belum menemukan workflow tagihan atau pengiriman threshold finance |
| Struk | Field sumber attachment ada, tetapi create mengisinya null | Belum terbukti ada jalur finance dari struk dengan deduplikasi lengkap |

Temuan prioritas:

1. `FinanceService.list` membatasi hasil ke 100 tanpa pagination. CSV memakai
   rows dari UI, sehingga tidak mewakili seluruh periode jika lebih dari 100.
2. Pemilihan budget memakai tanggal mulai budget di dalam rentang laporan.
   Budget bulanan bisa tidak terpilih ketika pengguna melihat satu minggu.
   `spentIdr` memakai transaksi rentang laporan, bukan periode masing-masing budget.
3. Custom range menggunakan tengah malam UTC; preset menggunakan timezone
   browser, sementara user memiliki timezone tersendiri. Batas hari perlu seragam.
4. Label “Saldo bersih” berasal dari income minus expense periode terpilih.
   Ganti menjadi “Selisih pemasukan–pengeluaran”; data ini bukan saldo rekening.
5. Daftar kategori form lebih sedikit daripada backend, termasuk tidak adanya
   gaji dan freelance pada pilihan form. Gunakan satu katalog kategori.
6. Donut hanya memakai lima kategori terbesar. Persentasenya tidak mencakup
   total pengeluaran jika ada kategori lain; tambahkan “Kategori lainnya” atau
   gunakan bar nominal yang jelas berlabel lima terbesar.

Sumber kode: `projects/app/components/dashboard/finance-view.tsx`,
`finance-report-charts.tsx`, `projects/api/src/modules/finance/finance.service.ts`,
`finance.repository.ts`, dan `projects/api/src/modules/agent/tools/finance-tools.ts`.

## Pelajaran produk pembanding

Ini evaluasi dokumentasi resmi, bukan hasil penggunaan langsung atau bukti
bahwa fitur tersebut akan meningkatkan retensi Satsy.

| Produk / sumber | Pola yang dipelajari | Adaptasi untuk Satsy |
| --- | --- | --- |
| [YNAB Targets](https://support.ynab.com/how-to-use-targets-rk5kkI9ks) | Target dengan periode dan perilaku isi ulang/set aside | Budget berulang yang mudah dibuat; target tabungan menyusul |
| [Monarch Review](https://help.monarch.com/hc/en-us/articles/5528707082516-Reviewing-Transactions) | Workflow transaksi perlu ditinjau | Inbox untuk nominal ambigu, kategori belum pasti, dan kandidat duplikat |
| [Monarch Recurring](https://www.monarchmoney.com/features/recurring) | Daftar/kalender tagihan dan langganan | Tagihan mendatang dengan aksi sudah bayar atau tunda pengingat |
| [Wallet Budgets](https://support.budgetbakers.com/hc/en-us/articles/7076953735314-Setup-Budgets) | Terpakai, tersisa, dan pembayaran terencana | Pisahkan pengeluaran aktual dengan komitmen tagihan |

Tidak mengasumsikan dukungan sinkronisasi bank Indonesia dari klaim global
produk pembanding. Integrasi rekening memerlukan riset tersendiri.

## Rancangan pengalaman

Navigasi awal: **Ringkasan · Transaksi · Budget · Tagihan**.
Laporan mendalam dapat dibuka dari Ringkasan. Review tampil sebagai badge dan
filter Transaksi, sehingga tidak perlu menambah menu utama.

### Ringkasan

Urutan konten:

1. Periode aktif dan aksi “Catat transaksi”.
2. Sisa budget total jika pengguna sudah menetapkannya, pengeluaran tercatat,
   dan tagihan belum dibayar pada periode itu.
3. Area tindakan: transaksi perlu dicek, tagihan terdekat, kategori melewati budget.
4. Ringkasan singkat dengan tautan ke transaksi sumber.
5. Grafik ringkas dan transaksi terbaru; laporan lengkap tersedia terpisah.

Jika budget total belum ada, tampilkan ajakan menetapkannya. Jangan menjumlahkan
budget total dengan budget kategori. Setiap angka pengeluaran harus jelas
berdasarkan transaksi terkonfirmasi yang tercatat.

### Pencatatan dan review

Contoh: “makan siang 35rb pakai GoPay” menghasilkan ringkasan nominal, kategori,
tanggal, dan sumber pembayaran, dengan aksi koreksi atau batalkan.
“Ubah jadi 30rb” memperbarui transaksi terkait.

Input yang tidak cukup jelas meminta satu klarifikasi paling penting. Jika
nominal belum diketahui, simpan draft capture terpisah sampai lengkap; jangan
memaksa transaksi bernominal nol ke model yang mensyaratkan nominal positif.
Transaksi ambigu yang sudah memiliki nominal bisa masuk `needs_review` dan
tidak dihitung dalam laporan terkonfirmasi.

Struk/PDF masuk setelah jalur teks dan review stabil. Tampilkan sumber dokumen,
hasil ekstraksi, dan indikator perlu dicek. Retry pesan/attachment tidak boleh
membuat transaksi ganda. Satu pesan bisa memuat beberapa transaksi sah, sehingga
kunci idempotensi perlu identitas item hasil capture, bukan message ID saja.

### Budget

MVP: total bulanan dan kategori, sisa nominal, kelebihan nominal, serta opsi
buat ulang bulan berikutnya. Peringatan 80%/100% dikirim maksimal sekali per
budget/periode/threshold. Perubahan limit tidak mengulang peringatan yang sama.

Budget dihitung memakai periodenya sendiri. Filter laporan tidak mengubah arti
progress budget. Tampilkan tanggal periode pada setiap budget. Siklus tanggal
gajian dan rollover ditambahkan belakangan dengan aturan eksplisit.

### Tagihan dan langganan

Simpan template, jadwal, nominal tetap atau berubah, serta occurrence tiap
periode. Tagihan belum dibayar adalah komitmen, bukan expense aktual.
“Sudah bayar” membuat atau menghubungkan satu transaksi saja; klik ulang aman.
Tunda pengingat tidak menggeser tanggal jatuh tempo. Jika nominal belum ada,
minta nominal saat pembayaran dicatat.

### Insight

Awali dengan perhitungan deterministik: kategori terbesar, budget terlampaui,
dan perbandingan periode setara. AI hanya merangkai penjelasan dari hasil itu.
Untuk bulan berjalan, bandingkan hingga hari yang setara, bukan sebulan penuh.
Jika data tipis, tampilkan keterbatasannya; jangan menyimpulkan kebiasaan dari
satu transaksi. Setiap insight dapat dibuka ke bukti transaksinya.

## Prioritas implementasi

| Tahap | Deliverable | Syarat selesai |
| --- | --- | --- |
| 0 — akurasi | Periode/timezone konsisten, budget benar, pagination dan ekspor seluruh hasil filter, label angka dan kategori seragam | Kasus >100 transaksi, pergantian hari lokal, dan budget lintas range lolos verifikasi |
| 1 — versi inti | Ringkasan baru, capture teks dan koreksi, transaksi dengan pencarian/filter, review, budget bulanan berulang | Bisa mencatat, memperbaiki, meninjau, dan melihat sisa budget melalui alur yang terhubung |
| 2 — tindak lanjut | Tagihan/langganan, threshold budget, ringkasan mingguan opt-in, struk/PDF dengan review dan deduplikasi | Pembayaran dan retry tidak menggandakan transaksi/pengingat; sumber dapat ditelusuri |
| 3 — perluasan | Target tabungan, siklus gajian, rollover, impor CSV dengan preview | Model saldo/alokasi dan aturan periode disepakati serta migrasi teruji |

Target tabungan harus menyimpan kontribusi atau alokasi eksplisit; tidak boleh
menganggap selisih pemasukan–pengeluaran otomatis sebagai tabungan.

Tunda sinkronisasi bank, investasi, akuntansi usaha, invoice, split bill bersama,
dan saldo rekening sampai ada kebutuhan pengguna yang terbukti. Jika akun dan
transfer kelak ditambahkan, transfer/top-up antar akun milik sendiri tidak
boleh dihitung sebagai pemasukan atau pengeluaran baru. Sejak versi inti,
capture perlu mengklarifikasi top-up/transfer agar tidak mencatat expense palsu.

## Catatan implementasi dan evaluasi

Pertahankan data transaksi/budget dan kepemilikan user yang sudah ada. Migrasi
bersifat tambahan; data lama tidak direka menjadi memiliki saldo, sumber struk,
atau confidence ekstraksi yang tidak diketahui. Pisahkan komponen ringkasan,
transaksi, budget, dan tagihan ketika implementasi dimulai.

Perluasan API mencakup pagination/filter, ekspor seluruh hasil filter, review,
koreksi lewat agent, template budget/tagihan, dan occurrence. Perhitungan tetap
di backend dan dipakai bersama oleh chat, dashboard, serta ringkasan terjadwal.
Ekspor harus konsisten dengan filter dan menangani formula spreadsheet pada
field teks. Perluasan data finance harus ikut ekspor akun dan penghapusan akun.

Verifikasi penting: isolasi pengguna, validasi mutasi, batas timezone, budget
lintas bulan, pemisahan draft/confirmed, koreksi transaksi yang sama, deduplikasi
retry, pembayaran tagihan idempoten, dan konsistensi ekspor dengan agregasi.

Ukur baseline sebelum menetapkan target: waktu pencatatan, tingkat koreksi,
review yang terselesaikan, transaksi/pengingat duplikat, serta pengguna yang
kembali mencatat dan memakai budget setelah empat minggu.

Rekomendasi rilis pertama adalah tahap 0 dan 1. Tahap 2 memperkuat hubungan
finance dengan kemampuan pengingat Satsy setelah angka dan capture dapat dipercaya.
