/**
 * Tabel rute web. API tidak tahu isi berkas ini — setelah callback Google ia
 * cuma mengembalikan `signed_in` dan `onboarded`, dan web yang memutuskan
 * tujuannya (lihat `lib/auth/guard.ts`).
 */
export const ROUTES = {
  /** Halaman depan, terbuka untuk siapa pun. */
  landing: "/",
  onboarding: "/onboarding",
  /** Halaman pembuka pengguna yang sudah masuk (F10 §5). */
  dashboard: "/dashboard",
} as const
