# F04 — Tugas

Fase 1 · Versi 0.1 · 2026-09-04

## 1. Masalah

Tugas berbeda dari pengingat: tugas tidak punya satu momen. Ia menggantung sampai dikerjakan. Aplikasi to-do gagal justru karena hal ini — daftar bertambah panjang, tidak ada yang menagih, dan lama-lama daftarnya jadi sumber rasa bersalah, bukan alat kerja.

Di satsy, tugas punya peran ganda: ia bukan hanya daftar, tapi **bahan bakar untuk nudge proaktif**. Tugas yang mandek adalah sinyal paling berguna yang dimiliki satsy tentang apa yang sedang mengganjal penggunanya.

## 2. User story

> Sebagai **pengguna**, saya ingin **mencatat hal yang harus dikerjakan tanpa menentukan kapan**, supaya **saya bisa mengeluarkannya dari kepala sekarang juga**.

> Sebagai **pengguna yang punya tugas menumpuk**, saya ingin **satsy menagih yang paling lama mandek**, supaya **daftar saya tidak jadi kuburan**.

> Sebagai **pengguna**, saya ingin **bertanya "hari ini ngapain aja"** dan mendapat jawaban singkat, supaya **saya tidak perlu membuka aplikasi lain**.

## 3. Cakupan

**Termasuk:** pembuatan, penyelesaian, penundaan, prioritas, tenggat opsional, tag, daftar dan filter lewat chat, deteksi tugas mandek.

**Tidak termasuk:** subtugas, ketergantungan antar tugas, assign ke orang lain, papan Kanban, estimasi waktu.

Subtugas sengaja dibuang. Setiap aplikasi to-do menambahkannya, dan setiap kali hasilnya adalah struktur yang harus dikelola. Untuk asisten berbasis chat, tugas dengan `body` panjang sudah cukup.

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
- Maksimum 7 item ditampilkan. Lebih dari itu, ringkas dan tawarkan filter.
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

Tugas mandek masuk kandidat nudge di [F08](F08-asisten-proaktif.md), tunduk pada ambang kegunaan dan batas frekuensi di sana.

Setelah `nudge_count` mencapai 3 tanpa perubahan status, satsy berhenti menagih dan menawarkan menutupnya:

```
satsy: "Revisi proposal klien A" udah 3 minggu nggak gerak dan aku udah
       nanya 3 kali. Masih relevan, atau kita tutup aja?

       [ Masih relevan ]  [ Tutup aja ]
```

Ini penting untuk kepercayaan. Asisten yang menagih tanpa henti berubah jadi sumber stres, dan pengguna akan mematikan proaktif — merusak justru pembeda utama produk.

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

Skenario: Tugas mandek terdeteksi
  Diberikan tugas priority 3 dengan updated_at 8 hari lalu dan status active
  Ketika evaluasi nudge berjalan
  Maka tugas itu masuk daftar kandidat nudge

Skenario: Nudge berhenti setelah tiga kali
  Diberikan tugas dengan nudge_count = 3 dan status masih active
  Ketika evaluasi nudge berjalan
  Maka satsy menawarkan menutup tugas alih-alih menagih lagi
  Dan setelah pengguna memilih "Masih relevan", nudge_count direset ke 0

Skenario: Daftar dibatasi supaya bisa dibaca
  Diberikan pengguna punya 20 tugas aktif
  Ketika dia bertanya "tugas apa aja"
  Maka satsy menampilkan maksimum 7 yang paling relevan
  Dan menyebutkan jumlah sisanya dengan tawaran filter
```

## 6. Data

`items` dengan `kind = 'task'`. Kolom yang relevan: `priority`, `due_at` (opsional), `tags`, `last_nudged_at`, `nudge_count`, `completed_at`.

Indeks `idx_items_stale` menopang deteksi tugas mandek.

## 7. Edge case

| Kasus | Penanganan |
|-------|------------|
| Tugas tanpa judul yang bermakna ("itu") | Minta klarifikasi sekali, simpan sebagai catatan kalau tidak dijawab |
| Pengguna punya 200 tugas aktif | Tawarkan sesi pembersihan; jangan diam-diam menyembunyikan |
| Tugas selesai lalu dibatalkan | `status` kembali ke `active`, `completed_at` dikosongkan |
| Tugas berubah jadi pengingat ("ini kerjain besok jam 9") | `UPDATE` pada baris yang sama: `kind` menjadi `reminder`, `due_at` terisi. Ini alasan `items` satu tabel. |
| Semua tugas mandek sekaligus (pengguna cuti seminggu) | Nudge dibatasi maksimum 1 per hari; jangan kirim 12 nudge sekaligus |

## 8. Metrik

| Metrik | Target |
|--------|--------|
| Tingkat penyelesaian tugas | ≥ 45% dalam 14 hari |
| Rasio tugas mandek | ≤ 30% dari tugas aktif |
| Nudge yang menghasilkan tindakan | ≥ 15% |
| Tugas ditutup lewat tawaran "masih relevan?" | Dipantau — ini sinyal kesehatan daftar |

## 9. Ketergantungan

[F02](F02-smart-capture.md) untuk pembuatan, [F08](F08-asisten-proaktif.md) untuk nudge.
