# F11 — Langganan & Pembayaran

Fase 1 · Versi 0.2 · 2026-09-07

## 1. Masalah

Kemauan membayar harus diuji sedini mungkin. Menunda monetisasi sampai "produknya matang" berarti membangun berbulan-bulan tanpa tahu apakah ada yang mau membayarnya.

Pada saat yang sama, pembayaran adalah tempat friksi paling mahal: setiap langkah tambahan antara "mau bayar" dan "sudah bayar" menghapus sebagian pengguna yang sudah yakin.

## 2. Paket

Tiga tingkat, satu trial. Yang terlihat pengguna ada di tabel; yang menjaga biaya ada di bawahnya.

| | **Gratis** | **Pro** | **Max** |
|---|---|---|---|
| Harga | Rp0 | **Rp29.000/bln** · Rp249.000/thn | **Rp49.000/bln** · Rp419.000/thn |
| Kanal | Telegram | Telegram + WhatsApp | Telegram + WhatsApp |
| Pengingat | 3/hari | tanpa batas | tanpa batas |
| Tugas | 3/hari | 15/hari | tanpa batas |
| Acara | 3 per bulan kalender | 10 per bulan kalender | tanpa batas |
| Sinkron Google Calendar | — | ✓ | ✓ |
| Catatan & memori | 5, permanen | 50, permanen | tanpa batas, permanen |
| Kontak | 3 | tanpa batas | tanpa batas |
| File | — tidak bisa mengirim maupun mengakses | 15 GB | 35 GB |
| Voice note | — | ✓ | ✓ |
| satsy di grup WhatsApp/Telegram | — | — | segera |
| PDF tools | — | — | segera ([F14](F14-pdf-tools.md)) |

| Paket khusus | Harga | Isi |
|--------------|-------|-----|
| **Trial Pro** | Rp0 · 7 hari | Seluruh isi Pro, tanpa pembayaran di muka. Sekali per akun Google. Batas 150 giliran AI. |
| **Promo peluncuran** | Rp149.000/tahun | Pro tahunan untuk 500 pengguna pertama, harga terkunci selamanya |

Paket **Bareng** (Rp79.000/bln untuk 3 pengguna) **ditunda ke fase berikutnya**. Kemampuan grup yang dulu jadi alasan utamanya sekarang ada di Max, dan menjual dua paket yang sama-sama menjanjikan "satsy di grup" hanya membingungkan orang di halaman harga. Analisis dan rancangannya tetap disimpan di [F13](F13-grup-dan-paket-bareng.md) untuk dipakai lagi kalau permintaan multi-pengguna benar-benar muncul.

### Kenapa batasnya seperti ini

**Gratis dibatasi per hari, bukan per bulan.** Kuota bulanan habis di tanggal 9 dan menyisakan tiga minggu tanpa produk — cara tercepat kehilangan pengguna yang belum sempat terbiasa. Batas harian membuat satsy tetap ada setiap hari, hanya dalam ukuran kecil. Kebiasaan harian adalah satu-satunya hal yang membuat orang bertahan cukup lama untuk membayar.

**Memori gratis permanen, tapi hanya 5.** Ini kebalikan dari rancangan sebelumnya, yang memberi memori tanpa batas selama 30 hari. Menghapus catatan orang setelah sebulan adalah pengkhianatan kecil yang mahal: produk yang dijual sebagai "ingatan kedua" tidak boleh lupa. Membatasi jumlahnya jujur dan bisa dipahami — "kamu punya 5 slot" adalah kalimat yang masuk akal, "catatanmu hilang bulan depan" tidak.

**File dimatikan total di Gratis, bukan dikecilkan.** Kuota kecil berarti tetap membayar penyimpanan, ekstraksi, dan embedding untuk pengguna yang tidak membayar apa pun — dan itu komponen biaya yang tidak ikut turun dengan skala. Pengguna gratis yang mengirim lampiran diberi tahu, bukan dibiarkan gagal diam-diam.

**Pro membatasi tugas dan acara, Max tidak.** Pembeda Pro–Max harus terasa oleh orang yang benar-benar memerlukannya, bukan sekadar angka di halaman harga. Yang membentur 15 tugas/hari atau 10 acara/bulan adalah pengguna yang memang memakai satsy sebagai sistem utamanya — persis orang yang selisih Rp20.000-nya paling kecil artinya.

**Grup hanya di Max.** Grup adalah tempat biaya AI paling sulit diramalkan: satu percakapan ramai bisa memakai giliran sebanyak seorang pengguna berat, dan yang memakainya belum tentu membayar. Menaruhnya di tingkat tertinggi menjaga kejutan biaya tetap di tempat yang harganya menanggungnya. Batas dan degradasi kuota grup mengikuti [F13 §4.5](F13-grup-dan-paket-bareng.md#45-kuota-dan-degradasi).

### Batas wajar pakai

Batas di tabel membatasi apa yang dibuat, bukan berapa kali satsy berpikir — dan yang berbiaya adalah yang kedua. Setiap paket karena itu punya anggaran giliran AI:

| Paket | Giliran AI/bulan | Setara | Setelah batas |
|-------|------------------|--------|---------------|
| Gratis | 60 | ~2/hari | Routing hemat wajib sejak giliran pertama; di atas 60 satsy tetap menyimpan pesannya sebagai catatan dan menjelaskan batasnya |
| Trial | 150 | ~21/hari selama 7 hari | Trial berhenti, ditawari berlangganan |
| Pro | 400 | ~13/hari | Tetap dilayani dengan model yang lebih hemat, diberi tahu sekali |
| Max | 700 | ~23/hari | Sama seperti Pro |

Voice note dan pembacaan file punya anggaran sendiri, karena biayanya tidak lewat giliran AI: satu transkripsi dibayar per detik dan satu foto per panggilan model, apakah percakapannya berlanjut atau tidak.

| Paket | Voice note | Foto & dokumen dibaca |
|-------|-----------|-----------------------|
| Gratis | — tidak diterima sama sekali | — tidak diterima sama sekali |
| Trial · Pro | 60 menit/bulan | 300/bulan |
| Max | 120 menit/bulan | 900/bulan |

Angka-angka ini **belum diverifikasi terhadap biaya nyata** ([05 §9](../05-unit-economics.md#9-yang-harus-diverifikasi-sebelum-angka-ini-dipakai-untuk-keputusan)). Keduanya ditaruh di atas pemakaian wajar yang diperkirakan dan di bawah titik satu orang menghabiskan harga langganannya sendiri; ukur di beta tertutup sebelum diperlakukan sebagai janji produk. Karena belum pasti, keduanya tidak dicantumkan di halaman harga — yang dijanjikan di sana adalah "voice note bisa", bukan sebuah angka.

Angka Pro dan Max berada tepat di bawah titik impas masing-masing — ~402 dan ~715 giliran ([05](../05-unit-economics.md#titik-impas)). Ini bukan kebetulan: batas wajar pakai adalah tempat harga bertemu biaya, dan menaruhnya di atas titik impas berarti menjual kerugian.

Anggaran 60 giliran untuk paket gratis lebih ketat daripada batas hariannya menyiratkan. Pengguna yang benar-benar memakai 3 pengingat + 3 tugas setiap hari akan membentur anggaran bulanan di sekitar hari ke-10. Itu disengaja, dan alasannya aritmetika: setiap pengguna gratis berbiaya nyata, dan pada konversi 8% setiap pembayar menanggung 12,5 di antaranya ([05 §6](../05-unit-economics.md#6-biaya-pengguna-gratis)). Batas harian menjaga kebiasaan; anggaran bulanan menjaga bisnisnya tetap hidup. Keduanya harus dinyatakan di muka, bukan ditemukan pengguna saat mentok.

### Trial 7 hari

Trial diambil saat onboarding ([F01](F01-onboarding-dan-kanal.md#43-pemilihan-paket)) dan **tidak meminta pembayaran di muka**.

Konsekuensi yang harus dipahami sejak awal: **QRIS adalah push payment.** Pengguna yang menarik uangnya sendiri; tidak ada instrumen tersimpan yang bisa ditagih otomatis. Trial ini karena itu tidak pernah berubah jadi langganan dengan sendirinya — di hari ke-7 pengguna harus membayar manual, dan kalau tidak, akun turun ke Gratis.

Ini menukar konversi otomatis dengan jangkauan pasar. Mensyaratkan kartu atau e-wallet ter-tokenisasi di depan akan memungkinkan auto-charge, tapi memotong mayoritas pengguna Indonesia yang membayar lewat QRIS. Pertukaran ini dipilih sadar, dan konsekuensinya muncul di target konversi: trial → berbayar ditargetkan 25%, jauh di bawah angka lazim trial berkartu.

Penjagaan terhadap penyalahgunaan, karena tidak ada gesekan pembayaran di depan:

| Penjagaan | Nilai | Alasan |
|-----------|-------|--------|
| Satu trial per akun aktif | `users.trial_used_at`; hapus akun menghapus identitas dan seluruh baris pengguna | Google OAuth membuat pembuatan akun massal lebih mahal daripada email, tetapi penghapusan data tetap utuh |
| Batas giliran AI selama trial | 150 | Pemakaian normal 7 hari ~90 giliran; longgar untuk pengguna asli, mengikat untuk penyalahguna |
| Biaya satu trial penuh | ~Rp3.500 | Pada target konversi 25%, biaya akuisisi lewat trial ~Rp14.000 per pembayar |

WhatsApp aktif selama trial. Menahannya menghapus alasan utama orang mencoba Pro.

Batasan paket gratis bukan angka arbitrer. Pada anggaran 60 giliran dengan routing hemat, setiap pengguna gratis berbiaya ~Rp2.600/bulan, dan pada konversi 8% setiap pembayar "membawa" 12,5 pengguna gratis ([05 §6](../05-unit-economics.md#6-biaya-pengguna-gratis)). Batas yang longgar mengubah paket gratis dari alat akuisisi menjadi lubang biaya.

## 3. Alur pembayaran

Seluruh alur dimulai dan berakhir di chat. Dashboard adalah alternatif, bukan keharusan.

```
Pengguna: upgrade

satsy: Dua pilihan.

       Pro — Rp29.000/bulan
       • WhatsApp, bukan cuma Telegram
       • Pengingat tanpa batas, 15 tugas/hari
       • 50 catatan — sekarang kamu cuma punya 5
       • Voice note, file 15 GB, sinkron Google Calendar

       Max — Rp49.000/bulan
       • Semuanya tanpa batas
       • File 35 GB
       • satsy bisa dimasukkan ke grup WhatsApp/Telegram

       [ Pro ]  [ Max ]

[Pengguna memilih Pro]

satsy: Bulanan Rp29.000, atau Rp249.000/tahun (hemat 28%).
       [ Bulanan ]  [ Tahunan ]

[Pengguna memilih Bulanan]

satsy: [gambar QRIS]

       Scan pakai aplikasi bank atau e-wallet apa aja.
       Rp29.000. Berlaku 15 menit.

[Webhook pembayaran masuk]

satsy: Beres. Pro kamu aktif sampai 4 Oktober.

       Sekarang mau langsung hubungkan WhatsApp?
       [ Ya ]  [ Nanti ]
```

Poin desain:
- **QRIS sebagai default.** Kanal QRIS Tripay mengenakan Rp750 + 0,7% — sekitar Rp953 dari Rp29.000 dan Rp1.093 dari Rp49.000. Tetap lebih masuk akal untuk paket bulanan daripada Virtual Account dengan biaya tetap sekitar Rp4.250.
- **Dua pilihan, bukan tiga.** Paket gratis tidak ikut ditampilkan di layar upgrade — pengguna sudah memakainya. Menampilkannya hanya menambah kolom yang harus dibaca sebelum memutuskan.
- **Manfaat dinyatakan dengan batas yang sedang pengguna rasakan** ("sekarang kamu cuma punya 5"), bukan daftar fitur generik. Angkanya diambil dari kuota pengguna itu sendiri, bukan ditulis tetap.
- **Max dinyatakan lewat satu hal yang Pro tidak punya**, bukan lewat pengulangan seluruh daftar Pro. Yang membedakan Max adalah hilangnya semua batas dan akses grup; sisanya sama.
- **Aktivasi langsung mengalir ke langkah berikutnya** — penautan WhatsApp adalah momen nilai berikutnya, bukan ucapan terima kasih.

## 4. Perpanjangan dan kegagalan

Berlangganan berulang lewat QRIS di Indonesia tidak semulus kartu kredit. Rancangannya:

Alur ini berlaku sama untuk akhir trial dan akhir periode berlangganan — keduanya berakhir tanpa penagihan otomatis.

| Waktu | Tindakan |
|-------|----------|
| H-3 sebelum berakhir | Pengingat di chat dengan tautan bayar |
| H-0 | Pengingat kedua |
| H+1 sampai H+3 | Masa tenggang. Layanan penuh tetap jalan. |
| H+4 | Turun ke paket gratis. Countdown penyimpanan file 7 hari dimulai dan peringatan dikirim. |
| H+10 | Peringatan terakhir bahwa file akan dihapus dalam satu hari |
| H+11 | Objek file di penyimpanan dihapus; histori dan metadata tetap ada |

**Data terstruktur tidak dihapus karena tidak membayar.** Item, catatan, kontak,
pesan, transkrip, dan histori tetap tersedia. Objek file adalah pengecualian
karena paket Gratis tidak memiliki kuota penyimpanan. File dipertahankan selama
7 hari sejak paket efektif menjadi Gratis dan dapat diunduh selama masa itu.
Upgrade sebelum tenggat membatalkan penghapusan.

Karena itu penurunan paket bekerja sebagai **kelebihan yang jadi baca-saja,
bukan yang dihapus**, kecuali objek file. Pengguna Pro dengan 40 catatan yang
turun ke Gratis tetap punya 40 catatan, semuanya tetap bisa dicari dan dibaca;
yang berhenti adalah pembuatan catatan baru sampai jumlahnya kembali di bawah
5. Kontak lama juga tetap terpakai untuk pengingat yang sudah ada. File lama
tetap dapat diunduh selama countdown 7 hari, lalu objek aslinya dihapus dan
entri histori ditampilkan sebagai file yang sudah tidak tersedia.

Satu pengecualian yang harus dinyatakan jujur: **WhatsApp mati saat turun ke Gratis.** Ini bukan pilihan produk melainkan biaya nyata — nomor pool dan lisensi WAHA dibayar per pengguna aktif ([05 §4](../05-unit-economics.md#4-biaya-lain-per-pengguna-pro-per-bulan)). Pengguna WhatsApp-saja diperingatkan sejak H-3, dengan tawaran menautkan Telegram supaya akunnya tidak kehilangan seluruh kanal sekaligus ([F01](F01-onboarding-dan-kanal.md#8-edge-case)).

## 5. Kriteria penerimaan

```gherkin
Skenario: Upgrade selesai di dalam chat
  Diberikan pengguna paket gratis mengetik "upgrade"
  Ketika dia memilih paket dan membayar lewat QRIS
  Maka plan berubah menjadi pro dalam waktu kurang dari 30 detik setelah webhook diterima
  Dan seluruh alur terjadi di dalam chat tanpa membuka browser

Skenario: Trial berakhir tanpa pembayaran turun ke gratis
  Diberikan pengguna trial mencapai hari ke-8 tanpa membayar
  Ketika langganan dievaluasi
  Maka plan berubah menjadi gratis
  Dan kanal WhatsApp dinonaktifkan
  Dan tidak ada data yang dihapus

Skenario: Trial tidak bisa diambil dua kali
  Diberikan users.trial_used_at sudah terisi
  Ketika pengguna meminta trial lagi
  Maka permintaan ditolak dengan tawaran berlangganan langsung

Skenario: Batas giliran trial ditegakkan
  Diberikan pengguna trial sudah memakai 150 giliran AI
  Ketika dia mengirim pesan berikutnya
  Maka satsy memberi tahu batas trial tercapai dan menawarkan berlangganan

Skenario: Webhook ganda tidak menagih dua kali
  Diberikan payment gateway mengirim webhook yang sama dua kali
  Ketika keduanya diproses
  Maka hanya satu baris payment yang tercatat
  Dan gateway_order_id yang unik mencegah duplikasi

Skenario: Pembayaran kedaluwarsa
  Diberikan QRIS dibuat 16 menit lalu dan belum dibayar
  Ketika pengguna mencoba membayar
  Maka pembayaran ditolak
  Dan satsy menawarkan membuat kode baru dengan satu ketukan

Skenario: Harga promo terkunci selamanya
  Diberikan pengguna berlangganan dengan promo Rp149.000/tahun
  Ketika harga daftar naik menjadi Rp299.000
  Maka perpanjangan pengguna itu tetap Rp149.000
  Karena price_idr tersimpan di baris subscriptions

Skenario: Masa tenggang menjaga layanan
  Diberikan langganan berakhir kemarin dan belum diperpanjang
  Ketika pengguna mengirim pesan
  Maka layanan Pro tetap berjalan penuh
  Dan satsy mengingatkan sekali, tidak setiap pesan

Skenario: Penurunan paket mempertahankan data terstruktur
  Diberikan pengguna Pro dengan 40 catatan turun ke paket gratis
  Ketika penurunan diterapkan
  Maka keempat puluh catatan tetap ada dan bisa dicari
  Dan hanya pembuatan baru yang ditolak sampai jumlahnya di bawah 5

Skenario: File dihapus tujuh hari setelah efektif turun ke Gratis
  Diberikan pengguna Pro memiliki file tersimpan
  Ketika paketnya efektif berubah menjadi Gratis setelah masa tenggang pembayaran
  Maka tanggal penghapusan file ditetapkan tujuh hari kemudian
  Dan peringatan dikirim saat countdown dimulai dan satu hari sebelum penghapusan
  Dan file tetap dapat diunduh selama countdown
  Dan upgrade sebelum tenggat membatalkan penghapusan
  Dan setelah tenggat objek file dihapus permanen dari penyimpanan
  Dan histori lampiran tetap ada tanpa tautan unduh

Skenario: Batas wajar pakai diberitahukan, bukan diblokir diam-diam
  Diberikan pengguna Pro mencapai 400 giliran AI bulan ini
  Ketika dia mengirim pesan berikutnya
  Maka satsy tetap membalas
  Dan memberi tahu sekali bahwa dia sedang di atas batas wajar
  Dan tidak mengulang pemberitahuan itu di setiap pesan

Skenario: Batas harian paket gratis tercapai
  Diberikan pengguna gratis sudah membuat 3 pengingat hari ini
  Ketika dia meminta pengingat keempat
  Maka satsy menolak membuatnya dan menjelaskan batas harian
  Dan menyebut kapan kuotanya pulih
  Dan menawarkan upgrade tanpa mengulang tawaran itu di setiap penolakan

Skenario: Anggaran giliran AI paket gratis habis
  Diberikan pengguna gratis sudah memakai 60 giliran AI bulan ini
  Ketika dia mengirim pesan berikutnya
  Maka pesannya tetap tersimpan di riwayat percakapan
  Dan satsy menjelaskan batasnya dan menawarkan upgrade
  Dan tidak ada giliran AI yang dibelanjakan untuk menolaknya

Skenario: Batas acara dihitung per bulan kalender, bukan per 30 hari
  Diberikan pengguna gratis membuat 3 acara pada 28 September
  Ketika dia membuat acara pada 1 Oktober
  Maka acara itu berhasil dibuat
  Karena kuota acara pulih di awal bulan kalender

Skenario: Pengguna gratis mengirim file
  Diberikan pengguna paket gratis mengirim PDF
  Ketika lampiran itu diterima
  Maka satsy tidak menyimpannya dan menjelaskan bahwa file hanya ada di Pro dan Max
  Dan tidak ada objek yang ditulis ke penyimpanan

Skenario: Max bisa dimasukkan ke grup, Pro tidak
  Diberikan pengguna paket Pro menambahkan satsy ke grup WhatsApp
  Ketika satsy bergabung
  Maka satsy menjelaskan bahwa grup hanya ada di Max lalu keluar
  Dan pengguna paket Max yang melakukan hal sama tetap dilayani
```

> **Belum dibangun: dukungan grup.** Skenario terakhir menggambarkan tujuannya, bukan keadaan sekarang. Kanal belum mengenali percakapan grup sama sekali — pesan dari grup datang dengan id obrolan yang tidak cocok dengan akun mana pun, lalu diabaikan. Sampai itu dibangun, **"satsy bisa masuk grup" tidak boleh dipakai untuk menjual Max**; barisnya di tabel paket harus dibaca sebagai rencana, sama seperti PDF tools, atau dicabut.

## 6. Data

`subscriptions`, `payments`, `usage_counters`, `users.plan`, `users.plan_expires_at`. Lihat [03](../03-model-data.md#subscriptions--payments).

`price_idr` disimpan di baris langganan, bukan diambil dari tabel harga saat perpanjangan. Ini yang membuat janji "harga terkunci selamanya" benar-benar bisa dipenuhi.

## 7. Penegakan kuota

Kuota diperiksa dari `usage_counters`, bukan dihitung ulang dari `messages` setiap kali. Penghitungan ulang bekerja sampai jumlah pesan besar, lalu diam-diam menjadi bottleneck.

Penambah counter dijalankan dalam transaksi yang sama dengan pencatatan pesan, supaya tidak bisa terjadi pemakaian yang tidak terhitung.

Ada dua bentuk kuota, dan keduanya butuh perlakuan berbeda:

| Bentuk | Contoh | Cara diperiksa |
|--------|--------|----------------|
| **Laju** — pulih dengan sendirinya | Pengingat/hari, tugas/hari, acara/bulan kalender, giliran AI/bulan | Counter berperiode di `usage_counters`. Periodenya harus disimpan eksplisit, karena periode harian mengikuti zona waktu pengguna sementara periode bulanan mengikuti bulan kalender di zona waktu itu juga |
| **Stok** — jumlah yang ada sekarang | Catatan & memori, kontak, penyimpanan file | Hitungan langsung dari tabelnya dengan indeks parsial, bukan counter. Counter untuk stok akan meleset setiap kali ada penghapusan, dan pengguna yang menghapus catatan lalu tetap ditolak akan menganggapnya bug — dengan benar |

**Dua kuota ditegakkan di dua tempat yang berbeda, dan itu bukan kelalaian.**

Anggaran giliran AI diperiksa **sebelum model dipanggil**: kalau habis, tidak ada yang perlu ditanyakan ke model, dan penolakannya berbiaya nol.

Kuota per jenis tidak bisa diperiksa sedini itu, karena sebelum model menjawab tidak ada yang tahu bahwa pesan "besok jam 9 meeting" akan jadi sebuah pengingat. Penegakannya karena itu ada di `ItemsService` — satu implementasi yang dipakai REST API maupun tool agent, sehingga aturannya tidak bisa berbeda antara dashboard dan chat. Penolakannya kembali sebagai hasil tool, dan model meneruskannya sebagai kalimat.

Yang menutup celah biayanya bukan urutan pemeriksaan, melainkan prompt: **batas paket ikut di blok profil pengguna** ([04 §3](../04-desain-ai-agent.md#susunan-yang-benar)), supaya model menyebut batasnya lebih dulu alih-alih memanggil tool yang sudah pasti ditolak. Yang masuk ke prompt adalah batasnya, bukan sisa kuotanya — sisa kuota bergerak di tengah sesi dan akan menghapus cache prefix setiap kali.

## 8. Edge case

| Kasus | Penanganan |
|-------|------------|
| Pengguna bayar dua kali karena tidak sabar | Deteksi, perpanjang periode alih-alih menagih ganda, beri tahu |
| Webhook tidak pernah datang padahal dana terpotong | Rekonsiliasi harian dengan gateway; sediakan perintah `/cekbayar` |
| Pengguna minta refund | Prosedur manual di fase 1; catat di `audit_log` |
| Langganan aktif tapi akun dihapus | Batalkan langganan berulang, catat, proses refund pro rata secara manual |
| Pembayaran berhasil saat pengguna sudah Pro | Perpanjang periode, jangan buat langganan kedua |
| Perubahan harga daftar | Hanya berlaku untuk langganan baru |
| Pengguna Pro naik ke Max di tengah periode | **Masa aktif tetap, bayar selisih untuk sisa harinya.** Nominal = (harga daftar Max − `price_idr` terkunci Pro) × sisa waktu ÷ panjang satu periode, dibulatkan ke atas ke ribuan, minimal Rp1.000. Hanya untuk panjang periode yang sama (bulanan → bulanan, tahunan → tahunan); pindah panjang periode tetap pembelian baru yang dimulai saat bayar. Kode bayar upgrade kedaluwarsa paling lambat saat Pro berakhir. Perpanjangan berikutnya memakai harga daftar Max |
| Pengguna membatalkan langganan | Tidak ada refund. Paket tetap aktif sampai `plan_expires_at`, lalu turun ke Gratis **tanpa** masa tenggang 3 hari. Bisa dilanjutkan sebelum tanggal itu; membayar perpanjangan juga membatalkan pembatalannya |
| Pengguna Max turun ke Pro | Berlaku di akhir periode berjalan, bukan seketika. Tidak ada refund pro rata di fase 1; nyatakan ini sebelum pembayaran, bukan sesudah |
| Pengguna Max turun ke Pro dengan file 30 GB | File tetap ada dan bisa diunduh; unggahan baru ditolak sampai di bawah 15 GB. Beri tahu di muka, dengan daftar file terbesar |
| Pengguna Max keluar dari Max sementara satsy masih di beberapa grup | satsy pamit dari grup dengan penjelasan, item grup tetap ada di akun pemilik |
| Zona waktu pengguna berubah di tengah hari | Kuota harian mengikuti zona waktu baru mulai periode berikutnya; jangan mengembalikan atau menghanguskan kuota hari berjalan |

**Proporsi harga saat naik paket — sudah diputuskan.** Dulu pengguna Pro yang naik ke Max di hari ke-3 kehilangan 27 hari yang sudah dibayar, sehingga orang yang menghitung menunggu periodenya habis. Sekarang selisihnya dihitung dari `price_idr` terkunci milik pengguna (bukan harga daftar Pro), untuk sisa harinya saja, dan tanggal berakhirnya tidak bergeser. Contoh: Pro bulanan Rp29.000 dengan sisa 15 dari 30 hari → (Rp49.000 − Rp29.000) × 15/30 = Rp10.000. Naik paket boleh ditawarkan kapan pun.

## 9. Metrik

| Metrik | Target |
|--------|--------|
| Konversi gratis → berbayar | ≥ 8% |
| Penyelesaian alur bayar setelah QRIS ditampilkan | ≥ 70% |
| Perpanjangan bulan pertama | ≥ 80% |
| Churn bulanan | ≤ 8% |
| Rasio pilihan tahunan | ≥ 30% — memperbaiki arus kas dan menekan churn |
| Rasio Max dari seluruh pelanggan | ≥ 15% — di bawah itu, selisih Rp20.000 tidak membeli apa pun yang cukup diinginkan |
| Upgrade Pro → Max dalam 90 hari pertama | ≥ 10% — menguji apakah batas Pro terasa mengikat pada orang yang tepat |

## 10. Ketergantungan

Tripay closed payment QRIS dan REST API NestJS untuk endpoint callback ([02 §3.5](../02-arsitektur-teknis.md#35-rest-api)). Callback diverifikasi dengan `X-Callback-Signature`, lalu status transaksi dibaca kembali dari API Tripay sebelum paket diaktifkan.
