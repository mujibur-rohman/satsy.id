# F04 — Tugas

Fase 1 · Versi 0.2 · 2026-09-07

## 1. Masalah

Tugas berbeda dari pengingat: tugas tidak punya satu momen. Ia menggantung sampai dikerjakan. Aplikasi to-do gagal justru karena hal ini — daftar bertambah panjang, tidak ada yang menagih, dan lama-lama daftarnya jadi sumber rasa bersalah, bukan alat kerja.

Di satsy, tugas yang mandek tetap punya nilai sebagai sinyal: umurnya disebut setiap kali daftarnya ditampilkan, karena angka itu melakukan pekerjaan yang tidak bisa dilakukan kalimat.

## 2. User story

> Sebagai **pengguna**, saya ingin **mencatat hal yang harus dikerjakan tanpa menentukan kapan**, supaya **saya bisa mengeluarkannya dari kepala sekarang juga**.

> Sebagai **pengguna yang punya tugas menumpuk**, saya ingin **satsy menagih yang paling lama mandek**, supaya **daftar saya tidak jadi kuburan**.

> Sebagai **pengguna**, saya ingin **bertanya "hari ini ngapain aja"** dan mendapat jawaban singkat, supaya **saya tidak perlu membuka aplikasi lain**.

## 3. Cakupan

**Termasuk:** pembuatan, penyelesaian, penundaan, prioritas, tenggat opsional, tag, daftar dan filter lewat chat, deteksi tugas mandek.

**Tidak termasuk:** subtugas, ketergantungan antar tugas, assign ke orang lain, papan Kanban, estimasi waktu.

Subtugas sengaja dibuang. Setiap aplikasi to-do menambahkannya, dan setiap kali hasilnya adalah struktur yang harus dikelola. Untuk asisten berbasis chat, tugas dengan `body` panjang sudah cukup.

### Kuota per paket

| Paket | Tugas baru |
|-------|-----------|
| Gratis | 3 per hari |
| Trial · Pro | 15 per hari |
| Max | tanpa batas |

Dihitung per **hari kalender di zona waktu pengguna**, dan hanya untuk pembuatan. Menyelesaikan, menunda, mengubah prioritas, dan memberi tag tidak menghitung kuota — itu semua adalah mengelola apa yang sudah ada.

15 tugas/hari di Pro adalah batas yang sengaja longgar untuk pemakaian normal dan mengikat untuk satu pola tertentu: memindahkan seluruh backlog dari aplikasi lain dalam satu duduk. Pola itu adalah pemakaian yang wajar, dan orang yang melakukannya adalah kandidat Max — bukan orang yang harus ditolak, melainkan orang yang harus diberi tahu ada tempat yang lebih cocok.

## 4. Perilaku

### 4.1 Prioritas

Prioritas tidak pernah ditanyakan. Model menetapkannya dari bahasa yang dipakai pengguna:

| Sinyal | Prioritas |
|--------|-----------|
| "penting banget", "urgent", "deadline hari ini" | 1 |
| "harus", "jangan lupa", ada tenggat dekat | 2 |
| Netral | 3 |
| "kalau sempat", "someday", "kapan-kapan" | 4 |

Pengguna bisa mengoreksi, tapi tidak pernah diminta memilih.

### 4.2 Daftar tugas lewat chat

```
Pengguna: hari ini ngapain aja

satsy: Hari ini:
       • 10:00 — Meeting tim mingguan
       • 15:00 — Kirim invoice klien B

       Yang belum kelar:
       • Revisi proposal klien A (5 hari)
       • Follow up vendor catering (2 hari)

       [ Tandai selesai ]
```

Aturan format:
- Default maksimum 7 item ditampilkan. Lebih dari itu, sebutkan `7 dari N`
  dan tawarkan filter atau lanjutan. Jika pengguna meminta semua, ambil seluruh
  halaman dan tampilkan semuanya; pesan boleh dipecah oleh channel.
- Tugas mandek menampilkan umurnya. Angka "5 hari" melakukan pekerjaan yang tidak bisa dilakukan kalimat.
- Tidak ada tabel, tidak ada emoji berlebihan. Ini dibaca di layar ponsel sambil berjalan.

### 4.3 Deteksi tugas mandek

Tugas dianggap mandek kalau `status = 'active'` dan `updated_at` lebih lama dari ambang berikut:

| Prioritas | Ambang mandek |
|-----------|---------------|
| 1 | 1 hari |
| 2 | 3 hari |
| 3 | 7 hari |
| 4 | 30 hari |

Tugas mandek ditampilkan dengan umurnya saat pengguna menanyakan daftarnya. satsy tidak menagihnya sendiri: sejak asisten proaktif dibatalkan, tidak ada pesan keluar yang tidak dijadwalkan pengguna.

## 5. Kriteria penerimaan

```gherkin
Skenario: Tugas dibuat tanpa waktu
  Ketika pengguna mengirim "harus revisi proposal klien A"
  Maka dibuat item kind=task dengan due_at kosong
  Dan prioritas ditetapkan otomatis tanpa menanyakan pengguna

Skenario: Prioritas disimpulkan dari bahasa
  Ketika pengguna mengirim "urgent banget, kirim laporan ke bos hari ini"
  Maka item task dibuat dengan priority = 1

Skenario: Penyelesaian dengan bahasa alami
  Diberikan ada tugas aktif "Revisi proposal klien A"
  Ketika pengguna mengirim "proposal klien A udah kelar"
  Maka tugas itu berstatus done dengan completed_at terisi
  Dan satsy mengonfirmasi tanpa meminta pengguna memilih dari daftar

Skenario: Referensi ambigu diklarifikasi sekali
  Diberikan ada dua tugas aktif yang keduanya menyebut "proposal"
  Ketika pengguna mengirim "proposal udah kelar"
  Maka satsy menampilkan kedua tugas dan meminta pengguna memilih
  Dan tidak menandai keduanya selesai

Skenario: Tugas mandek disebut umurnya
  Diberikan tugas priority 3 dengan updated_at 8 hari lalu dan status active
  Ketika pengguna bertanya "tugas apa aja"
  Maka tugas itu ditampilkan lengkap dengan umurnya

Skenario: Daftar dibatasi supaya bisa dibaca
  Diberikan pengguna punya 20 tugas aktif
  Ketika dia bertanya "tugas apa aja"
  Maka satsy menampilkan maksimum 7 yang paling relevan
  Dan menyebutkan jumlah sisanya dengan tawaran filter
```

## 6. Data

`items` dengan `kind = 'task'`. Kolom yang relevan: `priority`, `due_at` (opsional), `tags`, `completed_at`.

Indeks `idx_items_stale` menopang deteksi tugas mandek.

## 7. Edge case

| Kasus | Penanganan |
|-------|------------|
| Tugas tanpa judul yang bermakna ("itu") | Minta klarifikasi sekali, simpan sebagai catatan kalau tidak dijawab |
| Pengguna punya 200 tugas aktif | Tawarkan sesi pembersihan; jangan diam-diam menyembunyikan |
| Tugas selesai lalu dibatalkan | `status` kembali ke `active`, `completed_at` dikosongkan |
| Tugas berubah jadi pengingat ("ini kerjain besok jam 9") | `UPDATE` pada baris yang sama: `kind` menjadi `reminder`, `due_at` terisi. Ini alasan `items` satu tabel. |
| Semua tugas mandek sekaligus (pengguna cuti seminggu) | Daftar tetap dibatasi 7 item; jangan tumpahkan semuanya sekaligus |
| Pengguna memasukkan 20 tugas dari satu pesan panjang di paket Pro | Buat 15, sebutkan lima sisanya secara utuh supaya tidak hilang, tawarkan menyimpannya sebagai catatan atau melanjutkan besok |
| Pengguna Max turun ke Pro dengan 60 tugas aktif | Semua tugas tetap ada dan tetap muncul di daftar; hanya pembuatan baru yang dibatasi 15/hari |

## 8. Metrik

| Metrik | Target |
|--------|--------|
| Tingkat penyelesaian tugas | ≥ 45% dalam 14 hari |
| Rasio tugas mandek | ≤ 30% dari tugas aktif |
| Tugas mandek yang akhirnya ditutup pengguna | Dipantau — ini sinyal kesehatan daftar |

## 9. Ketergantungan

[F02](F02-smart-capture.md) untuk pembuatan.
