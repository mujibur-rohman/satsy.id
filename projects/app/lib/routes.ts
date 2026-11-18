/**
 * Tabel rute web. API tidak tahu isi berkas ini — setelah callback Google ia
 * cuma mengembalikan `signed_in` dan `onboarded`, dan web yang memutuskan
 * tujuannya (lihat `lib/auth/guard.ts`).
 */
export const ROUTES = {
  /** Halaman depan, terbuka untuk siapa pun. */
  landing: "/",
  /** Halaman statis publik, terbuka tanpa masuk. */
  about: "/tentang-kami",
  privacyPolicy: "/kebijakan-privasi",
  terms: "/syarat-ketentuan",
  onboarding: "/onboarding",
  /** Halaman pembuka pengguna yang sudah masuk (F10 §5). */
  dashboard: "/dashboard",
  reminders: "/pengingat",
  tasks: "/tugas",
  notes: "/catatan",
  events: "/acara",
  finance: "/keuangan",
  financeTransactions: "/keuangan/transaksi",
  financeBudgets: "/keuangan/budget",
  /** Manajer berkas: akar, berisi folder bawaan dan semua berkas. */
  files: "/file",
  pdfTools: "/pdf-tools",
  /** Sampah berkas. Segmen statis, jadi ia tidak bertabrakan dengan id folder. */
  filesTrash: "/file/sampah",
  /** Data sensitif: dienkripsi terpisah, dibuka satu per satu (F07). */
  /** Pencarian hybrid ke seluruh memori (F06). */
  search: "/pencarian",
  /** Halaman pengaturan lama; tetap dipakai sebagai pintu masuk/redirect. */
  settingsRoot: "/pengaturan",
  settings: "/pengaturan/akun",
  settingsPreferences: "/pengaturan/preferensi",
  settingsConnections: "/pengaturan/koneksi",
  settingsEnergy: "/pengaturan/energy",
  settingsGroups: "/pengaturan/grup",
  privacy: "/data-privasi",
  /** Paket dan pemakaian bulan ini terhadap batas wajar (F11). */
  subscription: "/langganan",
  history: "/riwayat",
  /** Pilih periode dan cara bayar sebelum paket berbayar aktif (F11). */
  checkout: "/checkout",
} as const

/** Checkout satu paket. Periodenya masih bisa diganti di halamannya. */
export const checkoutRoute = (
  tier: "small" | "pro" | "max",
  period: "monthly" | "yearly" = "monthly"
): string => `${ROUTES.checkout}?plan=${tier}&period=${period}`

/** Kode bayar satu tagihan, dan tempat Tripay memulangkan pembeli. */
export const paymentRoute = (paymentId: string): string =>
  `${ROUTES.checkout}/${paymentId}`

/** Satu folder di manajer berkas. Id folder selalu uuid. */
export const filesFolderRoute = (folderId: string | null): string =>
  folderId ? `${ROUTES.files}/${folderId}` : ROUTES.files
