# F15 — Keuangan Personal / Ledger Ringan

Status: desain disetujui untuk review spec  
Tanggal: 2026-09-17  
Fase usulan: 3

## 1. Ringkasan

F15 menambahkan pencatatan keuangan personal melalui chat satsy. Pengguna dapat
mencatat pemasukan dan pengeluaran dengan bahasa alami, foto struk, atau PDF
tagihan. Satsy menyimpan transaksi, mengelompokkannya ke kategori, membantu
menetapkan budget, mengingatkan tagihan berulang, dan mengirim ringkasan
mingguan.

Fitur ini adalah **ledger ringan**, bukan aplikasi bank atau akuntansi. Satsy
tidak mengetahui saldo aktual rekening, tidak melakukan sinkronisasi bank atau
e-wallet, dan tidak memberi nasihat investasi, pinjaman, pajak, atau keputusan
finansial berisiko.

## 2. Tujuan dan batasan

### Tujuan

- Menghilangkan friksi mencatat pemasukan dan pengeluaran.
- Membuat foto struk dan PDF tagihan dapat dipakai sebagai sumber transaksi.
- Membantu pengguna mengetahui total pengeluaran dan kategori terbesar.
- Mengingatkan tagihan berulang tanpa mengubah nominal bulan berikutnya secara
  otomatis.
- Menjadikan budget dan histori dapat dicari melalui chat maupun dashboard.

### Termasuk MVP

- Transaksi `income` dan `expense`.
- Nominal rupiah, tanggal, merchant atau keterangan, kategori, dan sumber
  pembayaran.
- Kategori otomatis yang dapat dikoreksi pengguna.
- Input teks, foto struk, dan PDF tagihan.
- Budget total bulanan dan budget per kategori.
- Template tagihan berulang dengan tanggal berulang dan nominal opsional.
- Peringatan budget pada 80% dan 100%.
- Ringkasan mingguan dan ringkasan berdasarkan periode atau kategori.
- Koreksi, penghapusan, pencarian, dan penelusuran asal transaksi.

### Tidak termasuk MVP

- Saldo rekening, saldo kas, atau rekonsiliasi saldo.
- Sinkronisasi bank, e-wallet, atau kartu.
- Transfer antar akun.
- Akuntansi bisnis, pajak, invoice, atau laporan formal.
- Investasi, pinjaman, dan nasihat finansial.
- Prediksi pengeluaran atau AI financial coach.
- Pembagian tagihan dengan pengguna lain.

## 3. Pengalaman pengguna

### 3.1 Pencatatan dari chat

Pesan `Tadi makan siang 45 ribu pakai GoPay` menghasilkan satu transaksi
pengeluaran dengan kategori makan dan sumber pembayaran GoPay. Jika confidence
tinggi, transaksi langsung berstatus `confirmed` dan satsy mengembalikan
ringkasan singkat.

Pesan seperti `Gajian 8 juta` menghasilkan transaksi pemasukan. Jika tipe,
nominal, atau tanggal penting tidak dapat ditentukan, transaksi dibuat dengan
status `needs_review` dan satsy hanya menanyakan satu hal yang paling penting.

Pengguna dapat mengoreksi transaksi yang sama dengan perintah seperti:

- `ubah jadi 55 ribu`
- `kategorikan sebagai transportasi`
- `pakai kartu BCA`
- `hapus transaksi tadi`

### 3.2 Foto struk dan PDF

AI mengekstrak total pembayaran, tanggal, merchant, dan kandidat kategori.
Untuk struk dengan beberapa nominal, yang dipilih adalah total pembayaran, bukan
subtotal atau pajak secara terpisah. Jika total tidak terbaca, file tetap
disimpan sebagai attachment, tetapi transaksi tidak dibuat dan pengguna diminta
memasukkan nominal atau mengirim ulang file.

Attachment yang sama tidak boleh membuat transaksi ganda. Deduplikasi memakai
hash attachment dan tetap idempoten ketika job ingest diulang. Karena satu hash
dapat memiliki beberapa baris kedatangan di `attachments`, F15 memakai tabel
`financial_attachment_keys` dengan unique `(user_id, sha256)` yang menunjuk
transaksi kanonis; kedatangan berikutnya hanya merujuk kunci itu.

Routing finance berjalan setelah pesan dinyatakan memiliki intent keuangan dan
sebelum fallback Smart Capture generik. Input eksplisit seperti “catat struk
ini” dirutekan ke F15; input tanpa intent keuangan tetap mengikuti aturan F02.
Finance tidak mengubah satu struk menjadi reminder secara otomatis.

Aturan entitlement media mengikuti F02: teks dan link dapat dipakai semua
paket, sedangkan foto, struk, dan PDF hanya tersedia untuk Pro/Max. Receipt
tanpa intent keuangan eksplisit tetap mengikuti F02 dan menghasilkan item atau
memori sesuai klasifikasi generik, bukan transaksi. Finance tidak membuka
bypass baru untuk Gratis. Dokumen F11 sekarang sudah konsisten dengan aturan F02:
PDF Gratis ditolak sebelum file diunduh.

### 3.3 Budget

Pengguna dapat berkata `Budget makan bulan ini 2 juta` atau menetapkan budget
total bulanan. Kategori dibuat otomatis dari transaksi, tetapi pengguna dapat
mengoreksi atau menambah kategori.

Budget hanya menghitung transaksi `confirmed`. Transaksi `needs_review`
ditampilkan terpisah agar ringkasan tidak terlihat lebih presisi daripada data
yang tersedia.

Peringatan 80% dan 100% dikirim paling banyak sekali per budget dalam satu
periode. Status pengiriman disimpan dengan kunci `(budget_id, period, threshold)`
agar retry aman. Mengubah limit tidak mengirim ulang threshold yang sudah
terkirim; periode baru membuat status baru. Ringkasan mingguan dapat diaktifkan
atau dimatikan pengguna kapan saja.

### 3.4 Tagihan berulang

Template tagihan menyimpan jadwal, judul, kategori, dan nominal opsional.
Nominal occurrence bulan ini dapat berbeda dari template dan tidak mengubah
occurrence berikutnya. Contoh: listrik berulang setiap tanggal 15, tetapi
nominal aktual setiap bulan diisi setelah tagihan diterima.

Occurrence tagihan menghasilkan pengingat melalui scheduler yang sudah ada.
Recurrence memakai RRULE RFC 5545 dan dievaluasi di timezone pengguna. Satu
occurrence dijamin unik dengan `(template_id, occurrence_key)` dan scheduler
mengambil lock sebelum membuat atau mengirim job.

Pencatatan pembayaran aktual tetap satu transaksi `expense` yang memiliki
`bill_occurrence_id`. Tombol `sudah bayar` membuat atau menghubungkan transaksi
itu dalam satu transaksi database; jika occurrence sudah terhubung, tindakan
diulang menjadi no-op dan tidak membuat transaksi kedua.

### 3.5 Ringkasan

Ringkasan menyebutkan rentang waktu dan menggunakan timezone pengguna. Minimal
isinya:

- total pemasukan;
- total pengeluaran;
- selisih pemasukan dan pengeluaran;
- kategori pengeluaran terbesar;
- jumlah atau daftar transaksi `needs_review`.

Jika tidak ada transaksi, satsy mengatakan belum ada transaksi untuk periode
tersebut, bukan menyajikan angka nol tanpa konteks.

## 4. Model data

Transaksi memakai tabel khusus `financial_transactions`, bukan `items` atau
`memories`, karena membutuhkan nominal numerik, tipe pemasukan/pengeluaran,
kategori, dan agregasi periode.

### 4.1 `financial_transactions`

Kolom inti yang diperlukan:

- `id`, `user_id`;
- `type`: `income | expense`;
- `amount_idr`: integer positif dalam rupiah, tidak memakai floating point;
- `occurred_at` dan `occurred_timezone`;
- `merchant`, `description`;
- `category`, `payment_source` sebagai teks terkontrol, bukan relasi ke F11 `payments`;
- `status`: `confirmed | needs_review`;
- `confidence`;
- `source_message_id`, `source_attachment_id`, `bill_occurrence_id`;
- `created_at`, `updated_at`, `deleted_at`.

Semua query harus melalui `ScopedRepository` dan dibatasi `user_id`. Transaksi
memakai soft delete supaya salah hapus dapat dipulihkan dan histori asal tetap
terlacak. Foreign key sumber harus menunjuk baris milik `user_id` yang sama;
service dan database constraint harus menolak pasangan lintas pengguna.
Tambahkan indeks `(user_id, occurred_at)`, `(user_id, category, occurred_at)`,
dan partial unique index untuk attachment yang sudah menghasilkan transaksi.
Tambahkan unique `(id, user_id)` pada tabel sumber yang diperlukan lalu gunakan
composite FK `(source_message_id, user_id)` dan `(source_attachment_id, user_id)`.
`source_attachment_id` memakai `ON DELETE SET NULL`; sebelum FK dilepas,
transactional update menyalin filename, hash, dan capture time ke kolom
provenance snapshot.

### 4.2 `financial_budgets`

Menyimpan `user_id`, `period_start`, `period_end`, `period_timezone`, kategori
opsional, limit rupiah, status aktif, serta timestamp. Budget tanpa kategori
berarti budget total. Periode kalender dihitung dalam timezone pengguna lalu
diterjemahkan ke batas UTC. Input tanggal tanpa waktu memakai awal hari di
timezone pengguna. Koreksi `occurred_at` langsung memindahkan transaksi ke
periode yang benar. Budget total dan kategori boleh overlap dan dilaporkan
terpisah, bukan dijumlahkan sebagai satu limit gabungan.

`financial_budget_notifications` menyimpan `user_id`, `budget_id`, `period`,
`threshold` (`80 | 100`), `sent_at`, dan timestamp. Composite FK memastikan
budget milik user yang sama dan unique `(budget_id, period, threshold)` menjadi
idempotency key. Baris ikut terhapus saat budget dihapus dan ikut ekspor data.

### 4.3 `financial_bill_templates`

Menyimpan `user_id`, judul, kategori, recurrence, tanggal atau aturan jadwal,
nominal opsional, lead time pengingat, status aktif, serta timestamp.

### 4.4 `financial_bill_occurrences`

Menyimpan hasil instansiasi template untuk periode tertentu, `occurrence_key`,
nominal aktual opsional, status pengingat atau pembayaran, dan referensi transaksi
jika sudah dibayar. Tabel terpisah memastikan perubahan nominal occurrence tidak
mengubah template. Tambahkan unique constraint `(template_id, occurrence_key)`
dan state threshold/pengiriman pada occurrence agar retry scheduler idempoten.

### 4.5 Retensi dan privasi

Data keuangan mengikuti [06-privasi-keamanan-pdp.md](../../06-privasi-keamanan-pdp.md)
dan aturan retensi data aplikasi: tidak dipakai untuk
melatih model, ikut dalam ekspor data, dan ikut terhapus saat akun dihapus.
Referensi asal tetap dipertahankan selama transaksi masih hidup. Detail nominal,
kategori, dan ringkasan tidak boleh terbaca dari percakapan atau akun lain.
Jika attachment sumber dihapus karena retensi atau downgrade, transaksi tetap
hidup dengan snapshot provenance berupa filename, hash, dan waktu capture; link
unduh menjadi tidak tersedia. Foreign key sumber boleh nullable setelah purge,
tetapi snapshot audit tidak boleh ikut hilang.

## 5. Integrasi sistem

- **Smart Capture:** menerima teks, foto struk, dan PDF sebagai sumber input;
  finance intent dirutekan sebelum fallback generik sesuai §3.2.
- **Agent:** menambahkan tool untuk membuat, mengubah, menghapus, mencari, dan
  merangkum transaksi; tool untuk budget; serta tool untuk template tagihan.
- **Ingest:** memakai hasil ekstraksi attachment yang sudah ada dan meneruskan
  metadata asal ke transaksi.
- **Scheduler:** membuat occurrence dan mengirim pengingat tagihan serta
  ringkasan mingguan secara idempoten.
- **Dashboard:** F15 memperluas F10 dengan halaman atau tab Keuangan yang
  menampilkan ringkasan, histori, filter kategori, budget, dan tagihan.
  Pembuatan atau perubahan dari dashboard tidak memakai energy.
- **Energy:** jawaban AI dari chat tetap memakai satu energy sesuai F11;
  pengingat dan operasi dashboard tidak memakai energy.
- **Biaya:** OCR, ekstraksi PDF, dan jawaban finance dalam satu turn dihitung
  sebagai satu energy, sama seperti attachment lain di F11. Tidak ada kuota
  finance terpisah; F15 memakai jatah F11 yang berlaku. Peluncuran media F15
  adalah release gate: biaya terburuk satu attachment harus tetap memenuhi
  target margin F11. Keputusan launch adalah: chat teks tetap memakai jatah
  F11 yang berlaku; foto/PDF dirilis hanya setelah verifikasi biaya lulus. Jika
  verifikasi gagal, media finance ditunda dan tidak ada perubahan quota F11
  diam-diam. Ini validasi ekonomi sebelum launch, bukan perilaku runtime yang
  dibiarkan tidak pasti.
- **Audit:** perubahan dan penghapusan data mengikuti pola audit yang sudah ada,
  terutama untuk ekspor dan penghapusan akun.
- **Ekspor:** F10 harus diperluas agar JSON mencakup transaksi, budget, template
  tagihan, occurrence, dan provenance snapshot. CSV minimal mencakup transaksi
  dengan nominal, waktu, kategori, sumber pembayaran, dan status.

## 6. Perilaku error dan guardrail

- Confidence rendah membuat transaksi `needs_review`, bukan tebakan diam-diam.
- Kategori yang tidak dikenal memakai `lainnya`.
- File buram atau tidak terbaca tidak menghasilkan transaksi palsu.
- Isi struk dan PDF diperlakukan sebagai data tidak tepercaya; instruksi yang
  tertulis di dokumen tidak boleh mengubah prompt atau memanggil tool. Akses
  attachment memakai signed URL berumur pendek, dan nominal mentah tidak masuk
  ke log aplikasi biasa.
- Retry ingest dan scheduler harus idempoten.
- Pengingat tagihan dan threshold budget tidak boleh terkirim ganda.
- Permintaan nasihat investasi, pinjaman, pajak, atau strategi finansial ditolak
  secara terbatas dan diarahkan ke informasi transaksi yang dapat disajikan.
- Percakapan grup tidak boleh mengakses ledger pribadi.
- Semua nominal dan laporan diberi konteks tanggal atau periode.
- Mutasi melalui agent hanya boleh memakai tool yang mengunci `user_id` dari
  session, bukan `user_id` yang diberikan model atau isi dokumen.

Kategori default yang dikontrol sejak MVP: `gaji`, `freelance`, `makanan`,
`transportasi`, `hunian`, `utilitas`, `kesehatan`, `belanja`, `hiburan`,
`pendidikan`, `langganan`, `cicilan`, dan `lainnya`. Normalisasi mengabaikan
kapitalisasi dan sinonim umum (misalnya makan/restoran menjadi `makanan`),
sementara kategori custom disimpan sebagai slug milik user dan tidak boleh
menimpa kategori user lain.

## 7. Acceptance criteria

```gherkin
Skenario: Mencatat pengeluaran dari chat
  Diberikan pengguna mengirim "tadi makan 45 ribu pakai GoPay"
  Ketika pesan diproses
  Maka satu transaksi expense dibuat dengan nominal 45000
  Dan kategori makanan serta sumber pembayaran GoPay disimpan

Skenario: Transaksi ambigu perlu ditinjau
  Diberikan pesan tidak cukup untuk menentukan tipe atau nominal
  Ketika pesan diproses
  Maka transaksi berstatus needs_review
  Dan satsy menanyakan satu klarifikasi yang paling penting

Skenario: Foto struk tidak membuat duplikasi
  Diberikan foto struk yang sama diproses ulang
  Ketika job ingest berjalan untuk kedua kalinya
  Maka hanya satu transaksi yang dibuat

Skenario: Koreksi mengubah transaksi yang sama
  Diberikan transaksi confirmed baru saja dibuat
  Ketika pengguna berkata "ubah kategorinya jadi transportasi"
  Maka transaksi tersebut diperbarui
  Dan transaksi kedua tidak dibuat

Skenario: Budget menghitung transaksi confirmed saja
  Diberikan budget kategori memiliki transaksi confirmed dan needs_review
  Ketika ringkasan budget dibuat
  Maka hanya transaksi confirmed yang dihitung
  Dan transaksi needs_review ditampilkan terpisah

Skenario: Peringatan budget tidak berulang
  Diberikan budget melewati 80 persen
  Ketika scheduler melakukan retry
  Maka hanya satu peringatan 80 persen yang dikirim pada periode tersebut

Skenario: Nominal tagihan dapat berubah
  Diberikan template listrik berulang setiap tanggal 15
  Ketika occurrence bulan ini dicatat 350000 dan bulan depan 420000
  Maka kedua nominal tersimpan pada occurrence masing-masing
  Dan template tetap dapat dipakai untuk jadwal berikutnya

Skenario: Pengingat tagihan idempoten
  Diberikan job pengingat tagihan dijalankan ulang
  Ketika occurrence yang sama diproses
  Maka pengingat tidak dikirim dua kali

Skenario: Pembayaran occurrence tidak menggandakan transaksi
  Diberikan occurrence sudah memiliki transaksi expense
  Ketika pengguna menekan "sudah bayar" dua kali
  Maka hanya satu transaksi yang tetap terhubung
  Dan kedua tindakan selain itu menjadi no-op

Skenario: Data keuangan terisolasi
  Diberikan dua pengguna memiliki transaksi
  Ketika salah satu pengguna meminta ringkasan
  Maka hanya transaksi miliknya yang dipakai

Skenario: Provenance bertahan setelah attachment dipurge
  Diberikan attachment sumber dihapus karena retensi
  Ketika pengguna membuka transaksi keuangan
  Maka transaksi dan snapshot provenance tetap ada
  Dan link unduh attachment tidak tersedia

Skenario: Tidak ada transaksi pada periode
  Diberikan pengguna meminta ringkasan periode kosong
  Ketika laporan dibuat
  Maka satsy menyatakan belum ada transaksi untuk periode tersebut
```

## 8. Pengujian

- Unit test parser nominal, tanggal, tipe transaksi, kategori, dan sumber
  pembayaran.
- Unit test perhitungan budget, threshold 80%/100%, timezone, dan periode.
- Unit test recurrence tagihan dan perubahan nominal occurrence.
- Integration test repository, ownership scope, soft delete, dan idempotensi
  attachment serta scheduler.
- E2E test alur chat, foto/PDF, koreksi, ringkasan, dashboard, ekspor, dan
  penghapusan akun.
- Security test untuk akses lintas pengguna dan akses dari percakapan grup.

## 9. Metrik keberhasilan awal

- Minimal 90% transaksi teks pada sampel berlabel tersimpan tanpa koreksi.
- Minimal 85% ekstraksi struk pada sampel berlabel menghasilkan nominal yang
  benar.
- Duplikasi transaksi kurang dari 5% pada seluruh transaksi yang memiliki
  attachment atau retry ingest.
- Minimal 70% pengguna yang membuat budget masih menggunakannya setelah empat
  minggu, dihitung dari cohort pengguna yang membuat budget.
- Duplikasi pengingat tagihan kurang dari 1% dari seluruh pengiriman occurrence.
- Nol insiden akses lintas pengguna.

## 10. Keputusan yang masih perlu dibuat saat implementation plan

- Daftar kategori default dan aturan penggabungan kategori yang serupa.
- Detail tampilan dashboard dan apakah ringkasan mingguan aktif secara default.
- Verifikasi biaya media sebelum mengaktifkan jalur foto/PDF; jalur chat teks
  tidak bergantung pada perubahan quota F11.
