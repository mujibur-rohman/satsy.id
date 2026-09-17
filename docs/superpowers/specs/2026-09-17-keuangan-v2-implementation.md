# Keuangan v2 — tahap akurasi dan versi inti

Implementasi mengikuti [proposal riset](2026-09-17-keuangan-v2-research-proposal.md), tahap 0–1.

## Perubahan

- Halaman `/keuangan`: Ringkasan, Transaksi, Budget. Ringkasan memprioritaskan
  sisa budget, transaksi perlu dicek, dan kategori terbesar dengan tautan filter.
- Pencarian, filter jenis/status/kategori, pagination, dan ekspor seluruh hasil
  filter. CSV memakai timezone akun dan menetralkan formula pada field teks.
- Transaksi `needs_review` dapat ditinjau dan dikonfirmasi melalui form.
  Laporan/budget hanya menghitung transaksi `confirmed`.
- Periode form dan laporan menggunakan timezone akun, bukan timezone browser.
  Nilai selisih pemasukan–pengeluaran tidak disebut saldo rekening.
- Budget mengikuti periodenya sendiri, termasuk ketika laporan hanya satu
  minggu. Batas akhir tanggal budget bersifat inklusif.
- Budget baru hanya memiliki pilihan mingguan (Senin–Minggu) atau bulanan,
  tanpa input rentang tanggal. Periode berjalan ditentukan server dalam timezone
  akun. Pemakaian otomatis mulai dari nol pada siklus berikutnya; transaksi lama
  tetap tersimpan. Occurrence dihitung tanpa menulis data dalam request GET.
- Daftar budget dan sisa budget menampilkan siklus aktif, terpisah dari filter
  laporan. Refresh berkala dan saat kembali ke tab mengambil siklus terbaru.
- Kategori berasal dari katalog API yang sama dengan normalisasi backend.
- Grafik memasukkan kategori di luar lima terbesar ke “Kategori lainnya”,
  mengisi bucket kosong dengan nol, serta mengikuti tema dan reduced motion.
- Router chat mengenali finance; tool pencarian, koreksi, dan penghapusan
  melengkapi capture. Koreksi/hapus wajib memiliki bukti lookup pada giliran itu.
- DTO update tervalidasi; nominal positif, bulat, dan tidak melampaui kolom
  integer. Identitas pemilik/sumber tidak dapat disisipkan lewat body publik.
- Ekspor JSON akun mencakup transaksi, budget, dan notifikasi budget.

## Keputusan produk versi ini

- Edit batas/hapus budget berlaku untuk seluruh seri. Mengganti mingguan ke
  bulanan atau sebaliknya memulai seri dari siklus berjalan. Form menjelaskan
  perilaku ini. Budget rentang tanggal lama tetap dapat dibaca; saat diedit lewat
  form baru, pengguna memilih siklus mingguan/bulanan.
- Beberapa budget total tidak dijumlahkan: ringkasan mengarahkan pengguna ke
  daftar periode. Budget kategori tidak ditambahkan ke budget total.
- Draft tanpa nominal meminta klarifikasi lewat chat; tidak dibuat transaksi
  bernominal nol. Struk/PDF, deduplikasi capture media, tagihan, notifikasi
  threshold, ringkasan mingguan, target tabungan, dan rollover tetap tahap berikut.
- Chat tidak menambahkan tool budget/tagihan pada rilis ini. Pengingat biasa
  tetap menggunakan tool reminder yang sudah ada.
- Ekspor transaksi mengembalikan seluruh hasil sebagai JSON untuk CSV client;
  ekspor streaming/job diperlukan jika volume data kelak menjadi sangat besar.

## API dan migrasi

`GET /finance/transactions` kini mengembalikan
`{ items, total, offset, limit, nextOffset }`, bukan array. Filter tambahan:
`search`, `type`, `status`, `category`, `offset`, `limit` (maksimal 100).

`GET /finance/transactions/export` mengembalikan seluruh hasil filter tanpa
pembatasan halaman. `GET /finance/categories` menyediakan katalog kategori.
Create/update transaksi menerima `status`. Create budget menerima `cadence`
(`weekly | monthly`), `limitIdr`, dan kategori opsional; tanggal ditentukan
server. Update menerima subset field yang sama. `sourceMessageId` hanya dipasok
lewat context internal agent.

Migrasi `1760400000000-FinanceMonthlyBudgets` menambahkan kolom boolean
`repeat_monthly` dengan default false. Data lama tetap budget sekali pakai.
Migrasi sudah diterapkan pada database pengembangan lokal. Deployment lain
perlu menjalankan migrasi sebelum menjalankan kode baru.

Penyesuaian 18 September: `1760600000000-FinanceBudgetCadence` menambahkan
`cadence` dan mengisi budget bulanan berulang lama sebagai `monthly`. Budget
sekali pakai lama tetap utuh. Migrasi cadence sudah diterapkan secara terpisah
di lokal. Migrasi fitur lain `RemoveContacts1760500000000` yang muncul bersamaan
gagal pada percobaan gabungan; transaksi gabungan di-rollback sebelum migrasi
finance dijalankan terpisah. Perubahan kontak bukan bagian pekerjaan keuangan.

## Verifikasi yang tersedia

- API: `npm run build`, `npm run lint`.
- Unit finance/router/agent: `npx vitest run src/modules/finance src/modules/agent src/modules/users/data-privacy.service.spec.ts`.
- Database lokal: `node --env-file-if-exists=.env node_modules/vitest/vitest.mjs run --config vitest.config.e2e.ts test/finance-v2.e2e-spec.ts`.
  Data fixture dibuat di dalam transaksi dan di-rollback; tidak memakai akun pengguna.
- App: `npm run typecheck`, `npm run build`, lint file finance,
  `node --test scripts/finance.test.mjs`.
- Browser: `scripts/finance-browser-smoke.mjs` di API, setelah build API dan
  server lokal app/API aktif. Membutuhkan Playwright dan Chrome; modul Playwright
  dapat ditentukan lewat `PLAYWRIGHT_MODULE`. Membuat akun sintetis lokal dan
  membersihkannya dalam finally. Memeriksa create, edit, ekspor, budget berulang,
  review, konfirmasi, hapus, overflow mobile, dan runtime error. Screenshot
  disimpan di direktori temporary yang dicetak script.

Typecheck menyeluruh API (`tsc --noEmit`, termasuk semua file test) memiliki
error di test kalender dan tipe `supertest/types` yang sudah ada di luar scope.
Build API memakai konfigurasi build dan berhasil. Pengujian chat di sini memakai
tool/router serta provider mock, belum percakapan langsung WhatsApp/Telegram.

Verifikasi akhir setelah perubahan siklus budget: build app/API, typecheck app,
lint terkait, 27 unit test finance, 5 tes integrasi database, dan 4 tes helper
frontend lolos. Smoke browser berhasil untuk alur transaksi, kedua pilihan
budget tanpa input tanggal, review, ekspor, desktop/mobile, dan tanpa runtime
error. Fixture sintetis dibersihkan. Reset mingguan dan bulanan diverifikasi
dengan memajukan waktu pengujian; riwayat 131 transaksi tetap tersedia.
