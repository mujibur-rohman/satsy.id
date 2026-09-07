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
| Kuota | 15 GB untuk Pro dan trial. Paket gratis tidak menyimpan objeknya sama sekali — isinya tetap dibaca dan diingat, tapi tidak ada berkas yang bisa diunduh lagi |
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
  Diberikan pengguna Pro sudah memakai 15 GB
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

Kolomnya ada di `memories`, bukan di `items`.

Versi awal dokumen ini menaruhnya di `items`, dan itu benar ketika catatan bebas
masih hidup di sana. Migrasi `RemoveItemNotes` memindahkannya ke `memories`, dan
di sanalah nomor rekening atau NIK sekarang mendarat — `items` tinggal berisi
hal yang bisa dikerjakan: pengingat, tugas, acara, kontak. Kolom brankas
mengikuti isinya, bukan mengikuti kalimat di dokumen ini.

```sql
ALTER TABLE memories
  ADD COLUMN is_vault          BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN content_encrypted BYTEA;

ALTER TABLE memories
  ADD CONSTRAINT memories_vault_shape CHECK (
    (is_vault = false AND content_encrypted IS NULL)
    OR
    (is_vault = true
      AND content_encrypted IS NOT NULL
      AND content = ''
      AND embedding IS NULL)
  );

ALTER TABLE attachments
  ADD COLUMN is_vault BOOLEAN NOT NULL DEFAULT false;
```

Ketika `is_vault = true`, `content` dikosongkan, isinya ada di
`content_encrypted`, dan `embedding` dibuang. Yang menegakkan itu bukan sopan
santun kode melainkan check constraint di atas: tidak ada jalur kode — termasuk
yang ditulis tahun depan oleh orang yang belum pernah membaca F07 — yang bisa
meninggalkan isi brankas dalam bentuk terang di kolom yang dicari, atau
meninggalkan embedding-nya untuk ditemukan pencarian rutin.

`summary` tetap terang. Itu label yang dipilih pengguna ("Rekening BCA"), dan
`/brankas` harus bisa menyebut isi brankas tanpa membuka satu pun.

Enkripsinya AES-256-GCM dengan `user_id` sebagai AAD, jadi baris yang berpindah
akun tidak lagi bisa dibuka. Kuncinya dari `VAULT_ENCRYPTION_KEY`, base64 32
byte; daftar dipisah koma adalah cara rotasinya — yang pertama dipakai menulis,
semuanya dicoba saat membuka.

`attachments` untuk file. `audit_log` mencatat setiap akses ke isi brankas lewat
aksi `vault_read` dan `vault_write`.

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
