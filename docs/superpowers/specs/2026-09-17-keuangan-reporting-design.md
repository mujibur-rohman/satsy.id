# Finance Reporting Dashboard

Status: design approved in conversation, pending written-spec review
Tanggal: 2026-09-17

## Tujuan

Memperluas halaman Keuangan yang sudah berjalan dengan laporan visual yang lebih
berguna untuk periode mingguan, bulanan, tiga bulan, dan range custom. Fitur ini
tidak mengubah alur pencatatan transaksi atau budget yang sudah ada.

## Pengalaman pengguna

Header laporan menyediakan preset `Minggu ini`, `Bulan ini`, `3 bulan`, serta
range custom dengan tanggal mulai dan akhir. Perubahan periode memuat ulang
ringkasan, chart, budget, dan daftar transaksi dengan rentang yang sama.

Overview menampilkan pemasukan, pengeluaran, saldo bersih, serta jumlah
transaksi. Chart utama berupa ApexCharts line/area yang membandingkan pemasukan
dan pengeluaran per bucket waktu. Bucket menggunakan hari untuk range pendek,
minggu untuk range menengah, dan bulan untuk range panjang. Chart kategori berupa
donut berdasarkan pengeluaran terkonfirmasi.

Workspace data menggunakan tab Transaksi dan Budget. Tabel transaksi mengikuti
periode aktif, menampilkan tanggal, keterangan, kategori, sumber pembayaran,
jenis, dan nominal. Pada layar kecil tabel berubah menjadi daftar baris yang
tetap mempertahankan informasi inti.

Tombol Export CSV mengekspor tepat transaksi yang sedang tampil setelah semua
filter periode dan filter lokal diterapkan. Kolom ekspor: tanggal, jenis,
nominal, merchant/keterangan, kategori, sumber pembayaran, dan status. Nilai
menggunakan format aman CSV dengan escaping untuk koma, kutip, dan baris baru.

## API dan data flow

`GET /finance/summary?from=&to=` diperluas dengan:

- `timeline`: bucket, label, income, expense, dan net;
- `categories`: kategori expense terkonfirmasi dan nominalnya;
- `comparison`: nilai periode sebelumnya yang setara untuk insight perubahan.

Agregasi tetap dibatasi `user_id`, status `confirmed` untuk chart finansial,
dan batas waktu memakai interval `[from, to)`. API tetap menjadi sumber
kebenaran untuk agregasi sehingga UI tidak menghitung angka laporan dari hanya
sebagian transaksi.

Daftar transaksi UI mengambil endpoint transaksi dengan `from` dan `to` yang
sama. Export berjalan di client dari rows yang sudah tersedia di UI dan tidak
membuat request rahasia atau dataset berbeda.

## Komponen

- `FinanceView`: state periode, tab, filter, mutation, dan komposisi halaman.
- `FinanceReportCharts`: client-only wrapper ApexCharts untuk line/area dan
  donut chart.
- `FinancePeriodFilter`: preset dan custom date range.
- `FinanceTransactionTable`: tabel desktop, list mobile, dan export action.
- `financeApi` dan `useFinance`: tipe serta query key menerima periode aktif.

ApexCharts diload hanya pada client boundary untuk menghindari akses `window`
selama render server. Warna chart menggunakan palette analitik terpisah namun
selaras: hijau untuk income, coral untuk expense, amber untuk budget warning,
dan slate untuk pembanding. Semua warna memiliki pasangan dark mode.

## Perilaku kosong dan error

- Loading memakai skeleton untuk metrik, chart, dan tabel.
- Periode kosong menampilkan empty state yang menjelaskan periode aktif, bukan
  chart kosong tanpa konteks.
- Error summary atau transaksi ditampilkan inline dan tidak menghapus data
  periode sebelumnya sampai request baru berhasil.
- Custom range divalidasi agar tanggal akhir tidak lebih awal dari tanggal awal.
- Export disabled ketika tidak ada transaksi dan memberi toast informatif.
- Reduced motion mematikan animasi chart dan transisi dekoratif.

## Pengujian

- Unit test agregasi timeline untuk range pendek, menengah, dan panjang.
- Unit test perbandingan periode dan batas interval `[from, to)`.
- Unit test CSV escaping dan kesesuaian kolom dengan data tabel.
- Typecheck dan lint app serta API.
- Test manual responsive pada desktop dan mobile, light dan dark mode.

## Di luar scope

- PDF export atau image export.
- Forecast/prediksi keuangan.
- Sinkronisasi bank atau e-wallet.
- Mengubah model pencatatan transaksi.
