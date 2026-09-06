# Satsy — Panduan Desain & Frontend

Dokumen ini adalah sumber kebenaran untuk semua keputusan visual di proyek ini.
Kalau ada konflik antara kebiasaanmu dan dokumen ini, dokumen ini yang menang.

## Tentang produk

Satsy adalah asisten pribadi berbasis chat (WhatsApp & Telegram) yang mengurus
pengingat, tugas, jadwal, catatan, kontak, dan dokumen — plus integrasi ke tools
lain seperti kalender dan aplikasi catatan.

Maskotnya seekor tupai bernama Satsy. Tupai dipilih karena gesit sekaligus
punya kebiasaan menyimpan dan mengingat di mana simpanannya berada.

**Pengguna:** anak muda, freelancer, dan pekerja di Indonesia, usia 20–35.
**Rasa yang dituju:** hangat, akrab, gesit, bisa diandalkan. Seperti teman yang
rapi, bukan seperti perangkat lunak korporat.

**Bahasa antarmuka: Bahasa Indonesia.** Semua label, tombol, pesan error, dan
copy ditulis dalam Bahasa Indonesia kecuali diminta lain.

---

## Palet warna

Ini bukan saran. Jangan pernah memakai warna di luar daftar ini tanpa diminta.

### Light mode

| Peran         | Nama           | Hex       | Dipakai untuk                                         |
| ------------- | -------------- | --------- | ----------------------------------------------------- |
| Primary       | Oranye tupai   | `#F97A3D` | Isi tombol utama, badge aktif, maskot, aksen          |
| Primary hover | Oranye tua     | `#E8661F` | State hover tombol utama                              |
| Teks aksen    | Oranye teks    | `#B24A16` | Link dan teks berwarna (WAJIB, lihat aturan kontras)  |
| Teks utama    | Cokelat kacang | `#3D2B1F` | Semua heading dan body text                           |
| Teks sekunder | Cokelat pudar  | `#6B5344` | Deskripsi, caption, label                             |
| Teks samar    | Cokelat samar  | `#9C8574` | Placeholder, metadata, hint                           |
| Background    | Krim           | `#FFF6EC` | Latar halaman                                         |
| Surface       | Putih          | `#FFFFFF` | Kartu, panel, modal                                   |
| Surface tint  | Peach lembut   | `#FFE0C7` | Highlight, badge pasif, area terpilih                 |
| Border        | Garis          | `#EADCCB` | Semua border dan pemisah                              |
| Border kuat   | Garis kuat     | `#D9C3AB` | Border hover, pemisah tegas                           |
| Aksen         | Mint           | `#2FBFA0` | Ikon integrasi, indikator tersambung, ilustrasi kecil |

### Warna status

| Peran             | Hex       | Teks di atasnya |
| ----------------- | --------- | --------------- |
| Sukses            | `#2E9E6B` | `#FFFFFF`       |
| Sukses (tint)     | `#E3F5EC` | `#1B5F41`       |
| Peringatan        | `#F0A81E` | `#523503`       |
| Peringatan (tint) | `#FEF3DC` | `#7A5407`       |
| Bahaya            | `#DB4B4B` | `#FFFFFF`       |
| Bahaya (tint)     | `#FCE9E9` | `#8E2626`       |

### Dark mode

Jangan pakai abu-abu netral — itu membunuh kehangatan brand. Semua netral di
dark mode harus punya undertone cokelat.

| Peran          | Hex       |
| -------------- | --------- |
| Background     | `#1B1310` |
| Surface        | `#291D18` |
| Surface tinggi | `#33241D` |
| Border         | `#3F2E25` |
| Teks utama     | `#F5E9DE` |
| Teks sekunder  | `#BFA893` |
| Teks samar     | `#8C7563` |
| Primary        | `#FF9557` |
| Teks aksen     | `#FFB183` |
| Mint           | `#4FD6B8` |

### Aturan kontras (kritis, jangan dilanggar)

`#F97A3D` di atas putih hanya punya kontras sekitar 2.9:1. **Warna ini tidak
boleh dipakai untuk teks apa pun.** Ia hanya untuk bidang isi (tombol, badge,
ikon dekoratif, ilustrasi).

Untuk teks berwarna oranye — link, label aktif, angka statistik — selalu pakai
`#B24A16`. Untuk teks di atas tombol oranye, pakai putih.

Semua teks wajib lolos WCAG AA (4.5:1 untuk teks normal, 3:1 untuk teks besar).
Kalau ragu, hitung dulu sebelum memakai.

### Proporsi pemakaian

Kira-kira 60% krim, 30% cokelat, 10% oranye. Oranye adalah aksen, bukan warna
dominan. Halaman yang penuh oranye kehilangan kesan hangatnya dan jadi berisik.
Mint dipakai lebih sedikit lagi — anggap sebagai bumbu.

---

## Tipografi

**Display & heading:** Baloo 2 — huruf bulat dan hangat, mendukung karakter cute
tanpa jadi kekanak-kanakan.
**Body & UI:** Plus Jakarta Sans — bersih, sangat terbaca, dan dibuat untuk
konteks Indonesia.
**Angka data:** Plus Jakarta Sans dengan `font-variant-numeric: tabular-nums`.

Jangan pakai font lain. Jangan pakai monospace untuk label kecil — itu ciri khas
desain generik dan tidak cocok dengan brand hangat.

### Skala

| Peran      | Ukuran | Line height | Weight | Font              |
| ---------- | ------ | ----------- | ------ | ----------------- |
| Display    | 44px   | 1.15        | 700    | Baloo 2           |
| H1         | 32px   | 1.2         | 700    | Baloo 2           |
| H2         | 24px   | 1.3         | 600    | Baloo 2           |
| H3         | 19px   | 1.4         | 600    | Baloo 2           |
| Body besar | 17px   | 1.6         | 400    | Plus Jakarta Sans |
| Body       | 15px   | 1.6         | 400    | Plus Jakarta Sans |
| Label      | 14px   | 1.4         | 500    | Plus Jakarta Sans |
| Caption    | 13px   | 1.5         | 400    | Plus Jakarta Sans |

Panjang baris maksimal 70 karakter untuk body text.

**Sentence case di mana-mana.** Tidak ada Title Case, tidak ada ALL CAPS —
termasuk untuk label kecil dan eyebrow. ALL CAPS bertentangan langsung dengan
karakter hangat brand ini.

---

## Bentuk dan spasi

Brand ini bulat. Sudut tajam terasa dingin dan salah di sini.

| Elemen            | Radius  |
| ----------------- | ------- |
| Tombol dan input  | `12px`  |
| Kartu dan panel   | `20px`  |
| Modal dan sheet   | `24px`  |
| Badge dan pill    | `999px` |
| Avatar dan maskot | `999px` |

Skala spasi: 4, 8, 12, 16, 24, 32, 48, 64. Jangan pakai nilai di luar skala.

Border selalu `1px solid` warna border. Jangan pakai border tebal.

**Bayangan:** sangat halus dan berwarna hangat, bukan abu-abu.
`0 2px 8px rgba(61, 43, 31, 0.06)` untuk kartu, `0 8px 24px rgba(61, 43, 31, 0.12)`
untuk modal. Jangan pakai `rgba(0,0,0,0.1)` — itu terlihat generik dan dingin.

**Dilarang:** gradient sebagai dekorasi, glassmorphism, glow, neon, garis
hairline broadsheet, dan pola kartu identik yang membelah semua konten jadi
kotak-kotak seragam.

---

## Maskot

Maskot adalah aset merek paling berharga di produk ini. Perlakukan dengan hati-hati.

- Muncul di hero, empty state, onboarding, layar sukses, dan halaman error.
- **Jangan** muncul di dashboard yang padat data, tabel, atau layar pengaturan.
  Di sana ia mengganggu, bukan menyenangkan.
- Maksimal satu maskot per layar.
- Ukuran minimal 64px. Di bawah itu detailnya hilang — pakai logo mark saja.
- Jangan pernah mengubah warna, memutar, memiringkan, atau menambah efek pada
  file maskot.
- Setiap maskot wajib punya `alt` deskriptif, atau `aria-hidden="true"` kalau
  murni dekoratif.

Empty state selalu memakai maskot plus satu ajakan bertindak — bukan sekadar
tulisan "Belum ada data".

---

## Suara dan copy

Satsy berbicara seperti teman yang cekatan: santai, singkat, tidak lebay.

**Gunakan:**

- Kalimat aktif dan pendek. "Simpan catatan", bukan "Penyimpanan catatan".
- Sapaan "kamu", bukan "Anda". Produk ini akrab.
- Tombol yang menyebut aksinya. "Hubungkan Google Calendar", bukan "Lanjut".
- Nama aksi yang konsisten sepanjang alur. Tombol "Simpan" menghasilkan
  notifikasi "Tersimpan".

**Hindari:**

- Tanda seru di pesan sistem. Terbaca seperti berteriak.
- Kata "berhasil" di notifikasi sukses — notifikasinya sendiri sudah sukses.
  Tulis "Catatan tersimpan", bukan "Catatan berhasil disimpan!".
- Kata "mohon", "silakan", "cukup", "mudah", "tinggal".
- Bahasa gaul berlebihan. Hangat, bukan cringe. Satu dua kata santai boleh,
  seluruh kalimat slang tidak.
- Istilah teknis di permukaan. Pengguna mengatur "pengingat", bukan "cron job".

**Error:** sebutkan apa yang terjadi lalu apa yang harus dilakukan, satu kalimat,
tanpa minta maaf dan tanpa kata "Error:". Contoh: "Koneksi ke Google Calendar
putus. Hubungkan ulang."

---

## Aksesibilitas — standar minimum, bukan opsional

- Semua teks lolos WCAG AA.
- Fokus keyboard selalu terlihat: ring 2px `#F97A3D` dengan offset 2px.
- Target sentuh minimal 44×44px.
- Jangan pernah memakai warna sebagai satu-satunya penanda status — selalu
  tambah ikon atau teks.
- Hormati `prefers-reduced-motion`: matikan semua animasi non-esensial.
- Semua input punya `<label>` yang benar-benar terhubung.
- Dark mode wajib berfungsi penuh di setiap komponen yang kamu buat.

---

## Motion

Pakai gerakan hanya untuk merespons aksi pengguna — membuka, menutup,
mengonfirmasi. Durasi 150–250ms dengan easing `cubic-bezier(0.2, 0, 0, 1)`.

Satu momen animasi yang dikoordinasikan lebih baik daripada efek yang tersebar.
**Jangan** memberi animasi fade-and-slide-up pada setiap section saat scroll, dan
jangan memberi transisi hover pada setiap kartu. Dua hal itu adalah penanda
paling jelas dari halaman buatan AI.

Satu pengecualian yang boleh: maskot mendapat satu animasi kecil dan playful di
hero — misalnya ekor bergerak atau melambai — dijalankan sekali saat halaman
dimuat, bukan berulang tanpa henti.

---

## Cara kerja

Sebelum menulis kode UI baru:

1. Cek apakah komponennya sudah ada. Jangan bikin varian kedua dari sesuatu yang
   sudah ada.
2. Rencanakan dulu secara singkat: token warna apa yang dipakai, hierarki
   tipografi, dan struktur layout.
3. Tinjau rencana itu: apakah hasilnya terlihat seperti template SaaS mana pun,
   atau benar-benar terasa Satsy? Kalau generik, ubah dan sebutkan apa yang kamu
   ubah.
4. Baru menulis kode.

Setelah selesai, periksa sendiri: kontras terpenuhi, dark mode jalan, responsif
sampai 360px, fokus keyboard terlihat, dan tidak ada warna di luar palet.

**Habiskan keberanian desain di satu tempat saja.** Biarkan satu elemen jadi
yang paling berkesan di tiap layar — biasanya maskot atau satu angka besar — dan
buat sisanya tenang.

---

## Aturan teknis

- Semua warna didefinisikan sebagai CSS custom property atau token Tailwind.
  Jangan pernah menulis hex langsung di komponen.
- Nama token memakai peran, bukan warna: `--color-primary`, bukan `--color-orange`.
- Mobile first. Mayoritas pengguna membuka dari ponsel.
- Komponen ditulis kecil dan bisa dikomposisi. Kalau satu file lewat 200 baris,
  pecah.
- Jangan menambah dependensi UI baru tanpa bertanya lebih dulu.

### Token Tailwind

```js
// tailwind.config.js
theme: {
  extend: {
    colors: {
      primary: { DEFAULT: '#F97A3D', hover: '#E8661F', text: '#B24A16' },
      ink: { DEFAULT: '#3D2B1F', muted: '#6B5344', faint: '#9C8574' },
      cream: '#FFF6EC',
      peach: '#FFE0C7',
      line: { DEFAULT: '#EADCCB', strong: '#D9C3AB' },
      mint: '#2FBFA0',
      success: { DEFAULT: '#2E9E6B', tint: '#E3F5EC' },
      warning: { DEFAULT: '#F0A81E', tint: '#FEF3DC' },
      danger:  { DEFAULT: '#DB4B4B', tint: '#FCE9E9' },
    },
    fontFamily: {
      display: ['"Baloo 2"', 'sans-serif'],
      sans: ['"Plus Jakarta Sans"', 'sans-serif'],
    },
    borderRadius: { DEFAULT: '12px', card: '20px', modal: '24px' },
    boxShadow: {
      card: '0 2px 8px rgba(61, 43, 31, 0.06)',
      modal: '0 8px 24px rgba(61, 43, 31, 0.12)',
    },
  },
}
```
