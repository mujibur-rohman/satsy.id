# F07 — Brankas Dokumen & Data Penting

Fase 2 · Versi 0.1 · 2026-09-04

## 1. Masalah

Sebagian data yang orang simpan di asisten adalah data yang mereka sembunyikan dari orang lain: foto KTP, nomor rekening, kode akses, hasil pemeriksaan medis, salinan kontrak. Menyimpannya bersama catatan biasa adalah keputusan yang salah secara keamanan sekaligus salah secara persepsi.

Memoris memasarkan "brankas catatan aman terenkripsi". Untuk bertarung langsung, satsy perlu setara — dan lebih baik kalau bisa lebih jujur tentang apa artinya.

## 2. User story

> Sebagai **pengguna**, saya ingin **menandai sesuatu sebagai rahasia**, supaya **saya tahu itu diperlakukan berbeda dari catatan biasa**.

> Sebagai **pengguna**, saya ingin **menemukan foto KTP saya dalam 5 detik saat mengurus sesuatu**, supaya **saya tidak perlu mengaduk galeri**.

## 3. Cakupan

**Termasuk:** penandaan item sebagai rahasia, enkripsi tingkat kolom untuk isinya, akses yang memerlukan konfirmasi, pengelolaan lampiran, pencarian dokumen.

**Tidak termasuk:** pengelola kata sandi, autofill, berbagi ke orang lain, penyimpanan kunci kripto.

Baris terakhir penting. satsy bukan pengelola kata sandi dan tidak boleh memposisikan diri seperti itu — janji keamanan yang tidak bisa dipenuhi lebih berbahaya daripada tidak menawarkan fitur sama sekali.

## 4. Cara kerja

### Penandaan

Item ditandai rahasia dengan cara alami:

```
Pengguna: simpen nomor rekening BCA aku 1234567890, ini rahasia ya

satsy: 🔒 Tersimpan di brankas.
       Aku nggak akan nyebut isinya di ringkasan atau pengingat.
```

Atau model mendeteksinya sendiri dari isi: nomor kartu, NIK, kredensial, hasil medis. Deteksi otomatis selalu menghasilkan pemberitahuan, tidak pernah senyap:

```
satsy: 🔒 Ini kelihatannya data sensitif, jadi aku simpan di brankas.
       [ Bukan, biasa aja ]
```

### Perlakuan berbeda

| Aspek | Item biasa | Item brankas |
|-------|-----------|--------------|
| Penyimpanan | Enkripsi at-rest tingkat volume | Ditambah enkripsi tingkat kolom, kunci dari secret manager |
| Muncul di isi pengingat yang dikirim | Ya | Tidak pernah |
| Muncul di hasil pencarian umum | Ya | Hanya kalau pengguna menyebut secara spesifik |
| Ditampilkan di dashboard | Langsung | Perlu konfirmasi ulang |
| Masuk ke konteks LLM | Bebas | Hanya ketika pengguna bertanya langsung tentangnya |

Baris terakhir adalah yang paling penting dan paling mudah dilanggar tanpa sengaja. Isi brankas tidak boleh ikut terambil oleh pencarian memori rutin — kalau ikut, ia akan muncul di prompt untuk pertanyaan yang tidak ada hubungannya, dan itu berarti data paling sensitif pengguna dikirim ke penyedia LLM paling sering.

### Kejujuran tentang batasnya

Yang **tidak** bisa dijanjikan, dan harus dinyatakan terbuka:

- Bukan enkripsi ujung ke ujung. Ketika pengguna bertanya tentang isi brankas, isinya dikirim ke penyedia LLM untuk diproses.
- satsy bisa mendekripsi isinya. Kunci ada di sistem satsy, bukan di perangkat pengguna.

Alternatifnya — enkripsi dengan kunci milik pengguna — akan membuat AI tidak bisa membaca isinya sama sekali, yang menghapus seluruh gunanya. Yang bisa dijanjikan dengan jujur: lapisan enkripsi tambahan, isolasi dari konteks rutin, dan tidak ada akses manusia tanpa izin eksplisit.

Pernyataan ini masuk ke halaman keamanan ([06](../06-privasi-keamanan-pdp.md#10-yang-ditampilkan-ke-pengguna)).

## 5. Lampiran

| Aspek | Aturan |
|-------|--------|
| Kuota | 2 GB untuk Pro, tidak tersedia untuk paket gratis |
| Ukuran per file | 20 MB (batas praktis kanal) |
| Format didukung | Gambar, PDF, dokumen Office, teks, audio |
| Deduplikasi | Berdasarkan `sha256` per pengguna |
| Kunci objek S3 | Hash isi di bawah prefiks per pengguna, tidak memuat nama file |
| Akses | URL bertanda tangan berumur pendek, tidak pernah URL publik |

## 6. Kriteria penerimaan

```gherkin
Skenario: Item rahasia tidak muncul di pesan yang dikirim satsy
  Diberikan ada item brankas berisi nomor rekening
  Ketika pesan pengingat disusun
  Maka isinya tidak disebut dalam bentuk apa pun

Skenario: Isi brankas tidak masuk pengambilan rutin
  Diberikan ada item brankas dan pengguna bertanya hal yang tidak berkaitan
  Ketika pencarian memori berjalan
  Maka item brankas tidak masuk ke konteks yang dikirim ke LLM

Skenario: Akses langsung tetap bekerja
  Ketika pengguna bertanya "nomor rekening BCA aku berapa"
  Maka satsy menampilkan isinya
  Dan akses itu tercatat di audit_log

Skenario: Deteksi otomatis selalu diberitahukan
  Diberikan pengguna mengirim foto yang berisi NIK
  Ketika satsy mendeteksinya sebagai sensitif
  Maka item ditandai brankas
  Dan pengguna diberi tahu dengan opsi membatalkan penandaan

Skenario: Kuota penyimpanan ditegakkan
  Diberikan pengguna Pro sudah memakai 2 GB
  Ketika dia mengunggah file baru
  Maka unggahan ditolak dengan penjelasan
  Dan satsy menawarkan menampilkan file terbesar untuk dihapus

Skenario: File duplikat tidak menghabiskan kuota dua kali
  Diberikan file dengan sha256 yang sama sudah tersimpan
  Ketika pengguna mengirimnya lagi
  Maka tidak ada objek baru di S3
  Dan kuota tidak bertambah

Skenario: Penghapusan akun menghapus objek S3
  Ketika akun dihapus
  Maka seluruh objek S3 milik pengguna dihapus dalam 7 hari
  Dan penghapusan tercatat di audit_log
```

## 7. Data

`items` dengan kolom tambahan:

```sql
ALTER TABLE items
  ADD COLUMN is_vault        BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN body_encrypted  BYTEA;   -- dipakai menggantikan body kalau is_vault
```

Ketika `is_vault = true`, `body` dikosongkan dan isinya ada di `body_encrypted`. Ini memastikan tidak ada jalur kode yang tidak sengaja membaca isi brankas dalam bentuk terang dari kolom biasa.

`attachments` untuk file. `audit_log` mencatat setiap akses ke item brankas.

## 8. Edge case

| Kasus | Penanganan |
|-------|------------|
| Deteksi otomatis salah (menandai hal biasa) | Selalu ada tombol pembatalan; kesalahan ke arah aman lebih baik |
| Deteksi otomatis meleset (data sensitif tidak tertandai) | Pengguna bisa menandai belakangan; item dipindah dan dienkripsi ulang |
| Pengguna lupa apa saja yang ada di brankas | Perintah `/brankas` menampilkan daftar judul tanpa isi |
| Kunci enkripsi harus dirotasi | Enkripsi ulang bertahap sebagai pekerjaan latar |
| Downgrade ke paket gratis dengan 1,8 GB lampiran | File tetap ada dan bisa diakses; unggahan baru diblokir |

## 9. Metrik

| Metrik | Target |
|--------|--------|
| Pengguna Pro yang memakai brankas | ≥ 30% |
| Isi brankas bocor ke konteks rutin | 0 — ini kegagalan yang tidak boleh terjadi |
| Ketepatan deteksi otomatis | ≥ 85%, dengan kecenderungan salah ke arah menandai |
| Rata-rata pemakaian penyimpanan | Dipantau untuk penetapan kuota |

## 10. Ketergantungan

[F02](F02-smart-capture.md) untuk unggahan, [F06](F06-memori-dan-pencarian.md) untuk aturan pengecualian pencarian, secret manager untuk kunci.
