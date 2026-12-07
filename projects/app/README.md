# @satsy/app — dashboard web

Next.js App Router sebagai klien REST API ([02 §3.6](../../docs/02-arsitektur-teknis.md#36-dashboard-web),
[F10](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/features/F10-dashboard-web.md)). Tidak ada koneksi database
dari sisi web — semua data lewat `projects/api`.

Identitas merek mengacu pada [CLAUDE.md](./CLAUDE.md). Untuk area produk,
ketentuan Mantine dan latar putih pada bagian UI produk di bawah berlaku.

## Menjalankan

```bash
cp .env.example .env.local   # sekali saja
npm run dev                  # http://localhost:3000
```

API harus jalan lebih dulu di port 3100:

```bash
cd ../api && npm run db:up && npm run start:dev
```

## Analitik kunjungan landing

Isi `VISIT_INGEST_KEY` yang sama (minimal 32 karakter acak) di environment
`projects/app` dan `projects/api`, lalu jalankan migrasi database API. Kunci ini
hanya dibaca server dan tidak memakai prefix `NEXT_PUBLIC_`. `VISIT_API_URL`
opsional jika server Next perlu memakai alamat API internal yang berbeda.

Saat landing dibuka di browser, server mencatat satu kunjungan. Cookie anonim
berumur satu tahun dipakai untuk membedakan browser; database hanya menyimpan
hash penanda itu dan waktu kunjungan. Laporan harian, mingguan, dan bulanan ada
di halaman **Kunjungan** pada `admin.satsy.id`. Data mulai terkumpul setelah
fitur ini dipasang, tanpa mengisi riwayat kunjungan sebelumnya.

| Perintah            | Kegunaan            |
| ------------------- | ------------------- |
| `npm run dev`       | Server pengembangan |
| `npm run build`     | Build produksi      |
| `npm run typecheck` | `tsc --noEmit`      |
| `npm run lint`      | ESLint              |
| `npm run format`    | Prettier            |
| `npm run test:i18n` | Uji helper locale   |

## Bahasa Indonesia dan English

Web mendukung `id-ID` dan `en-US` tanpa menambah prefix URL. Sebelum login,
`lib/i18n-server.ts` memilih bahasa dari cookie `satsy_locale`, lalu header
`Accept-Language`, dan akhirnya fallback ke Indonesia. Pilihan ID/EN di landing,
onboarding, dan 404 menyimpan cookie selama satu tahun. Jika pengguna sudah
masuk, pilihan itu sekaligus disimpan lewat endpoint preferensi agar dashboard,
agent, dan pengingat memakai bahasa yang sama.

Root layout menghasilkan metadata dan atribut `<html lang>` sesuai request.
Rute dashboard dibungkus `AccountLocaleProvider`, sehingga locale akun selalu
menang setelah sesi tersedia. Teks client memakai `useI18n()`; Server Component
memakai `translate(locale, indonesia, english)` agar tidak diubah menjadi Client
Component hanya untuk terjemahan.

Metadata setiap route dashboard memakai `localizedAccountMetadata()` sehingga
judul tab sudah sesuai locale akun pada HTML pertama, bukan baru dikoreksi
setelah hydration. `npm run test:i18n` juga menginventarisasi seluruh route dalam
grup `(app)`; penambahan route baru akan gagal di CI sampai pasangan judul ID/EN
ikut didaftarkan.

## Susunan berkas

```
app/page.tsx         halaman depan, terbuka untuk siapa pun
app/onboarding/      empat layar onboarding
app/(app)/           rute yang menuntut sesi + onboarding selesai
app/(app)/dashboard/ "Hari ini", halaman pembuka dashboard
components/ui/       komponen shadcn (Base UI, style nova)
components/landing/  bagian halaman depan
components/dashboard/ rangka dan isi dashboard
components/          komponen milik produk
hooks/               hook React, termasuk hook data
lib/api/             klien REST + tipe DTO
lib/query/           setup TanStack Query
lib/routes.ts        tabel rute web
```

Rute di dalam grup `(app)` dijaga sekali di `app/(app)/layout.tsx`. Halaman
dashboard baru cukup diletakkan di dalam grup itu — penjagaannya sudah ikut.

## Strategi pengambilan data

Satu definisi query dipakai bersama server dan klien, jadi key dan fetcher tidak
mungkin melenceng di antara keduanya.

**1. Definisikan query sekali** di `lib/query/options.ts`:

```ts
export const itemsQuery = (query: ItemsQuery = {}) =>
  queryOptions({
    queryKey: queryKeys.items.list(query),
    queryFn: () => itemsApi.list(query),
  })
```

**2. Ambil lebih dulu di server**, lalu serahkan cache-nya ke klien:

```tsx
// app/item/page.tsx — Server Component
export default function Page() {
  return (
    <Hydrate queries={[itemsQuery({ kind: ["task"] })]}>
      <ItemList />
    </Hydrate>
  )
}
```

**3. Baca di klien** dengan definisi yang sama — datanya sudah ada, tidak ada
loading kedua:

```tsx
"use client"

export function ItemList() {
  const { data } = useItems({ kind: ["task"] })
  // ...
}
```

Kalau sebuah halaman tidak butuh data di HTML pertamanya, lewati langkah 2 dan
langsung pakai hook-nya.

### Aturan yang sudah dipasang

- **Sesi ikut sendiri.** `credentials: "include"` di browser; di server cookie
  diteruskan lewat `next/headers`. Tidak ada token yang disimpan di klien.
- **Query key lewat `queryKeys`** di `lib/query/keys.ts`, tidak pernah ditulis
  sebagai array mentah. `invalidateQueries({ queryKey: queryKeys.items.all })`
  membatalkan seluruh daftar item sekaligus.
- **4xx tidak diulang.** Permintaannya yang salah, mengulang tidak menolong.
  5xx diulang dua kali.
- **Mutasi tidak pernah diulang otomatis.** Mengirim dua kali lebih berbahaya
  daripada gagal sekali.
- **Error jadi kalimat** lewat `messageForUser()` — apa yang terjadi lalu apa
  yang harus dilakukan, tanpa kata "Error:".
- **Menandai selesai bersifat optimistis** (`useCompleteItem`): daftar berubah
  lebih dulu, dikembalikan kalau server menolak.

## Halaman dashboard yang sudah ada

| Rute         | Isi                                                                       | Sumber data        |
| ------------ | ------------------------------------------------------------------------- | ------------------ |
| `/dashboard` | Sapaan dan kanal tertaut. Agenda menyusul.                                | `/channels`        |
| `/file`      | Lampiran: suara, foto, dokumen, tautan — beserta isi yang berhasil dibaca | `/attachments`     |
| `/pencarian` | Pencarian hybrid ke seluruh memori (F06)                                  | `/memories/search` |
| `/langganan` | Paket sekarang dan pemakaian bulan ini                                    | `/billing`         |

Tiga catatan yang gampang keliru kalau halaman-halaman ini dilanjutkan:

- **Halaman File bukan pengelola berkas.** Yang jadi tokoh di tiap baris adalah
  kutipan isi — apa yang Satsy dengar di voice note dan baca di struk. Nama
  file cuma penanda. Baris yang gagal dibaca tetap ditampilkan dengan alasannya;
  itu satu-satunya jejak capture yang tidak jadi apa-apa (F02 §12).
- **Tautan unduh diminta saat diklik, bukan disimpan.** Umurnya lima menit dan
  ia mewakili berkas privat, jadi ia tidak pernah masuk ke state React —
  lihat `useDownloadAttachment`.
- **Pencarian di-debounce 300 ms.** Tiap pencarian memanggil model embedding di
  server, jadi mengetik delapan huruf tidak boleh jadi delapan panggilan.

Halaman Langganan sengaja read-only untuk sekarang: endpoint checkout Tripay
sudah ada di API, tapi alurnya belum dipasang di web. Kalau `configured` bernilai
false, halamannya mengatakan itu apa adanya.

## Rute dan pengalihan setelah masuk

| Rute          | Siapa yang boleh membuka                |
| ------------- | --------------------------------------- |
| `/`           | Siapa pun, termasuk yang sudah masuk    |
| `/onboarding` | Sudah masuk, `onboardedAt` masih kosong |
| `/dashboard`  | Sudah masuk dan onboarding selesai      |

Halaman depan tidak pernah mengalihkan pengunjung yang sudah masuk. Yang berubah
cuma ajakannya: `SignInCta` menampilkan "Lanjutkan dengan Google", "Lanjutkan
onboarding", atau "Buka dashboard" sesuai isi sesi.

API tidak tahu tabel rute dashboard. Setelah callback Google ia selalu kembali
ke `WEB_APP_URL` dengan `?signed_in=1&onboarded=0|1`, dan **web yang memutuskan
tujuannya** — logikanya di `lib/auth/guard.ts`, alamatnya di `lib/routes.ts`.

Param itu cuma petunjuk, bukan sumber kebenaran: pengguna bisa membuka `/` dari
bookmark tanpa param apa pun. Yang dibaca adalah `onboardedAt` di sesi.

| Keadaan                       | Hasil                                       |
| ----------------------------- | ------------------------------------------- |
| `?signed_in=1`, belum selesai | `/` → `/onboarding`, param dibuang dari URL |
| `?signed_in=1`, sudah selesai | `/` → `/dashboard`, param dibuang dari URL  |
| Belum masuk                   | `/dashboard` dan `/onboarding` → `/`        |
| Masuk, `onboardedAt` kosong   | `/dashboard` → `/onboarding`                |
| Masuk, sudah onboarded        | `/onboarding` → `/dashboard`                |
| `?auth_error=…`               | Pesan gagal di halaman depan                |

Halaman dashboard baru tidak perlu memanggil apa pun: `requireDashboardSession()`
sudah berjalan di layout grup `(app)`. Halaman di luar grup itu yang butuh sesi
memakai `loadSession()` dan `redirectIfOnboardingPending()`, jangan mengulang
logikanya.

## Onboarding

`/onboarding` menjalankan tiga layar [F01 §4](https://github.com/mujibur-rohman/satsy-hub/blob/main/docs/features/F01-onboarding-dan-kanal.md#4-alur):
survei, paket, kanal. Layar yang ditampilkan ditentukan
`nextStep` dari `GET /onboarding`, bukan state di klien — jadi tab yang ditutup
di tengah jalan melanjutkan dari tempat yang benar. Setelah layar kanal,
`ChannelHandoff` menyerahkan deep link Telegram dan/atau kode WhatsApp.

Langkahnya hanya bisa maju. Tombol "Coba gratis 7 hari" di layar kanal
(F01 §4.5) memanggil `POST /onboarding/plan`, dan `setOnboardingStep` di API
menolak menulis langkah yang lebih mundur dari yang sudah dicapai — jadi
pengguna tidak dilempar balik ke layar sebelumnya. Klien tidak perlu menjaga
apa pun soal ini.

## Maskot dan ikon

Aset mentahnya ada di [`/assets`](../../assets) dan **tidak dipakai langsung**.
Jalankan ulang setiap kali ada pose baru:

```bash
npm run assets:mascot
```

Skrip itu menghapus latar krim aslinya, memangkas ruang kosong, mengecilkan ke
512px (dari ~1 MB jadi ~90 KB), lalu menulis ke `public/mascot/` plus
`app/icon.png` dan `app/apple-icon.png`. Alasan tiap langkahnya ada di
[`scripts/build-mascots.mjs`](./scripts/build-mascots.mjs).

Pakai lewat komponen `<Mascot>`, jangan `<Image>` langsung — komponen itu yang
menegakkan aturan CLAUDE.md: minimal 64px, wajib `alt` deskriptif atau
`decorative`, dan tidak pernah diputar atau diubah warnanya.

```tsx
<Mascot pose="waving" size={168} priority className="mascot-enter" />
<Mascot pose="reminder" size={148} decorative />
```

| Pose          | Berkas        | Dipakai di                       |
| ------------- | ------------- | -------------------------------- |
| `waving`      | product.png   | Hero halaman depan               |
| `reminder`    | clock.png     | Pengingat terjadwal              |
| `celebrating` | happy.png     | Layar sukses setelah pilih kanal |
| `confused`    | not-found.png | Halaman 404                      |
| `sleeping`    | empty.png     | _belum dipakai_ — empty state    |
| `chatting`    | chat.png      | _belum dipakai_ — halaman kanal  |
| `documents`   | document.png  | _belum dipakai_ — File           |
| `running`     | run.png       | _belum dipakai_                  |

**Maksimal satu maskot per layar**, dan jangan dipakai di layar padat data,
tabel, atau pengaturan. Layar survei, paket, dan pemilihan kanal sengaja tidak
memakainya. `mascot-enter` adalah satu-satunya animasi dekoratif yang
diizinkan — sekali jalan saat halaman dimuat, hanya di hero.

## Token desain

Semua warna, radius, bayangan, dan skala tipografi ada di
[`app/globals.css`](./app/globals.css). Jangan menulis hex langsung di komponen.

Yang perlu diketahui saat memakainya:

| Kebutuhan             | Pakai                                          |
| --------------------- | ---------------------------------------------- |
| Teks oranye           | `text-primary-text` — **bukan** `text-primary` |
| Isi tombol utama      | `bg-primary` dengan `text-primary-foreground`  |
| Teks sekunder         | `text-muted-foreground`                        |
| Placeholder, metadata | `text-faint-foreground`                        |
| Skala tipografi       | `text-display` `text-h1`…`text-caption`        |
| Angka data            | tambahkan atribut `data-numeric`               |

Radius sudah dipetakan ke peran: `rounded-lg` 12px untuk tombol dan input,
`rounded-xl` 20px untuk kartu, `rounded-2xl` 24px untuk modal, `rounded-4xl`
untuk pill.

### Penyimpangan dari CLAUDE.md yang disengaja

Dokumen desain meminta teks putih di atas tombol oranye, tapi putih di atas
`#F97A3D` hanya **2.67:1** dan gagal WCAG AA — sementara dokumen yang sama
mewajibkan semua teks lolos AA. Isi tombol tetap `#F97A3D` persis seperti
diminta; labelnya memakai cokelat kacang `#3D2B1F` (**5.04:1**). Di dark mode
`#1B1310` di atas `#FF9557` (**8.45:1**).

## Menambah komponen

```bash
npx shadcn@latest add <nama>
```

### Tombol yang sebenarnya link

Base UI menganggap `Button` menghasilkan `<button>` asli. Kalau di-render jadi
elemen lain, `nativeButton` harus dimatikan — kalau tidak, elemennya keluar
dengan `type="button"` (atribut yang tidak berlaku di `<a>`) dan **tanpa**
`role="button"`:

```tsx
<Button nativeButton={false} render={<a href={url} />}>
  Lanjutkan
</Button>
```

### Penyesuaian pada komponen

Komponen bawaan shadcn dipakai apa adanya kecuali yang bertabrakan dengan
CLAUDE.md. Yang sudah disesuaikan: `text-primary` → `text-primary-text`,
`text-destructive` → `text-destructive-text`, `ring-foreground/10` →
`ring-border`, radius modal ke 24px, ring fokus jadi 2px, dan hover tombol utama
memakai `--primary-hover`. **Periksa hal yang sama setiap kali menambah
komponen baru.**

## UI produk Mantine

Dashboard, onboarding, dan checkout menggunakan Mantine 9. Theme bersama ada
pada `components/mantine/provider.tsx`; warna utama tetap `#f97a3d`, teks
`#3d2b1f`, serta warna status Satsy. Area produk memakai latar putih pada tema
terang dan mengikuti tema gelap ketika dipilih. Toggle dan preferensi tema dibagikan dengan halaman publik.

Ukuran desktop memakai heading 24 px, teks dasar 14 px, tombol 34 px, dan input
36 px. Perangkat sentuh tetap mendapat target tombol minimal 44 px. Tombol
utama memakai label putih dengan oranye `#c45117` agar kontrasnya terbaca; aksen
utama Satsy tetap memakai token tema yang sama.

`components/mantine/primitives.tsx` dan `overlays.tsx` menerjemahkan kontrak
komponen form yang sudah dipakai ke komponen Mantine. Interaksi, fokus keyboard,
modal, menu, tab, dan pemilihan tanggal ditangani Mantine, sementara hook data
dan validasi aplikasi tetap dipakai. Notifikasi mutasi memakai Mantine
Notifications, termasuk tombol urungkan. Kalender acara mempertahankan drag/drop
React Big Calendar; grafik keuangan menggunakan Mantine Charts.

Jalankan lint, typecheck, build, dan tes tugas/jadwal/i18n di aplikasi.
Suite `projects/e2e` melalui `npm run test:mobile-ui` menguji delapan halaman
pada 360/390/768/1280 px, delapan halaman lanjutan di desktop, navigasi, form,
aksesibilitas, kepadatan desktop, dan persistensi tema terang/gelap. Suite memakai
API sintetis terisolasi.
