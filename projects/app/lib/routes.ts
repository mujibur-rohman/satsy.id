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
  reminders: "/pengingat",
  tasks: "/tugas",
  notes: "/catatan",
  events: "/acara",
  contacts: "/kontak",
  /** Lampiran: suara, foto, dokumen, dan tautan yang pernah dikirim. */
  files: "/file",
  /** Data sensitif: dienkripsi terpisah, dibuka satu per satu (F07). */
  vault: "/brankas",
  /** Pencarian hybrid ke seluruh memori (F06). */
  search: "/pencarian",
  settings: "/pengaturan",
  privacy: "/data-privasi",
  /** Paket dan pemakaian bulan ini terhadap batas wajar (F11). */
  subscription: "/langganan",
} as const
