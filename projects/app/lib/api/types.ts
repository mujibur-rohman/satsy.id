/**
 * Cerminan DTO milik REST API. Kalau DTO di projects/api berubah, berkas ini
 * ikut berubah — tidak ada pembangkitan otomatis untuk sekarang.
 */

export const ITEM_KINDS = ["reminder", "task", "event"] as const
export type ItemKind = (typeof ITEM_KINDS)[number]

export const ITEM_STATUSES = [
  "active",
  "in_progress",
  "done",
  "snoozed",
  "cancelled",
  "archived",
] as const
export type ItemStatus = (typeof ITEM_STATUSES)[number]

export const ITEM_CREATORS = ["ai", "user", "system"] as const
export type ItemCreator = (typeof ITEM_CREATORS)[number]

export type Channel = "whatsapp" | "telegram"

export interface Item {
  id: string
  kind: ItemKind
  status: ItemStatus
  sortOrder: number
  title: string
  body: string | null
  dueAt: string | null
  endsAt: string | null
  allDay: boolean
  recurrence: string | null
  recurrenceUntil: string | null
  /** Menit sebelum `dueAt` untuk pesan ancang-ancang; null berarti tidak ada. */
  leadMinutes: number | null
  priority: number | null
  tags: string[]
  snoozedUntil: string | null
  completedAt: string | null
  sourceMessageId: string | null
  createdBy: ItemCreator
  createdAt: string
  updatedAt: string
}

export interface ScheduleConflict {
  id: string
  title: string
  dueAt: string
  endsAt: string
  allDay: boolean
}

export interface ItemMutation extends Item {
  conflicts: ScheduleConflict[]
}

export interface ItemPage {
  items: Item[]
  /** Baris yang cocok dengan filter, bukan baris yang dikembalikan. */
  total: number
  limit: number
  offset: number
}

export interface ItemsQuery {
  kind?: ItemKind[]
  status?: ItemStatus[]
  tags?: string[]
  dueAfter?: string
  dueBefore?: string
  completedAfter?: string
  /**
   * Widens the due window from "starts inside it" to "runs through it", so a
   * multi-day event still appears on every day it covers. Needs both bounds.
   */
  overlaps?: boolean
  q?: string
  limit?: number
  offset?: number
}

export interface ItemTagsQuery {
  kind?: ItemKind[]
  status?: ItemStatus[]
}

export interface ItemTag {
  tag: string
  count: number
}

export interface ItemTagPage {
  tags: ItemTag[]
}

export interface ItemNavigationCounts {
  today: number
  reminders: number
  tasks: number
}

export type FinancialType = "income" | "expense"
export interface FinancialAttachment {
  id: string
  kind: "audio" | "image" | "pdf"
  filename: string
  mimeType: string
  sizeBytes: number
}
export interface FinancialTransaction {
  id: string
  type: FinancialType
  amountIdr: number
  occurredAt: string
  occurredTimezone: string
  merchant: string | null
  description: string | null
  category: string
  paymentSource: string | null
  attachment: FinancialAttachment | null
  createdAt: string
}
export interface FinancialBudget {
  id: string
  periodStart: string
  periodEnd: string
  periodTimezone: string
  category: string | null
  limitIdr: number
  active: boolean
  spentIdr?: number
  repeatMonthly: boolean
  cadence: "daily" | "weekly" | "monthly" | null
  templateStart?: string
  templateEnd?: string
}
export interface FinanceSummary {
  from: string
  to: string
  income: number
  expense: number
  transactionCount: number
  categories: { category: string; amount: number }[]
  sources: {
    source: string | null
    income: number
    expense: number
    count: number
  }[]
  budgets: FinancialBudget[]
  timeline: { bucket: string; income: number; expense: number }[]
  comparison: { from: string; to: string; income: number; expense: number }
}

export interface CreateItemInput {
  kind: ItemKind
  title: string
  body?: string | null
  dueAt?: string | null
  endsAt?: string | null
  allDay?: boolean
  recurrence?: string | null
  recurrenceUntil?: string | null
  leadMinutes?: number | null
  priority?: number | null
  sortOrder?: number
  tags?: string[]
}

export type UpdateItemInput = Partial<CreateItemInput> & {
  status?: ItemStatus
}

export interface BulkItemsInput {
  ids: string[]
  action: "complete" | "delete" | "priority"
  priority?: number
}

export type TaskBoardStatus = "active" | "in_progress" | "done"
export interface TaskBoardMove {
  id: string
  status: TaskBoardStatus
  sortOrder: number
}

/** Sama persis dengan `USER_PLANS` di API — "plus" tidak pernah ada di sana. */
export type UserPlan = "free" | "small" | "pro" | "max"

export interface CurrentUser {
  id: string
  email: string
  displayName: string | null
  /** Zona waktu IANA, misalnya `Asia/Jakarta`. */
  timezone: string
  locale: SupportedLocale
  plan: UserPlan
  planExpiresAt: string | null
  /** File paling lama dihapus pada tanggal ini kalau total file masih lebih dari 50 MB. */
  storagePurgeAt: string | null
  primaryChannel: Channel
  /** Null selama pengguna masih di onboarding (F01 §4). */
  onboardedAt: string | null
}

export interface UserAccount {
  email: string
  displayName: string | null
}

export interface UpdateUserAccountInput {
  displayName: string
}

export const USER_PERSONAS = ["ringkas", "ramah", "tegas"] as const
export type UserPersona = (typeof USER_PERSONAS)[number]

export type SupportedLocale = "id-ID" | "en-US"

export interface UserPreferences {
  persona: UserPersona
  timezone: string
  locale: SupportedLocale
  primaryChannel: Channel
}

export type UpdateUserPreferencesInput = Partial<UserPreferences>

/* ---------------------------------------------------------------------------
   Onboarding (F01 §4) — tiga layar berurutan: survei, paket, kanal.
--------------------------------------------------------------------------- */

export const ONBOARDING_STEPS = ["survey", "plan", "channels"] as const
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number]

export const USE_CASES = ["kerja", "pribadi", "keduanya"] as const
export type UseCase = (typeof USE_CASES)[number]

export const USER_ROLES = [
  "karyawan",
  "freelance",
  "usaha",
  "mahasiswa",
  "lainnya",
] as const
export type UserRole = (typeof USER_ROLES)[number]

export interface OnboardingState {
  /** Layar terakhir yang selesai; null sebelum layar pertama. */
  completedStep: OnboardingStep | null
  /** Layar yang harus ditampilkan sekarang; null kalau onboarding sudah selesai. */
  nextStep: OnboardingStep | null
  onboardedAt: string | null
  plan: string
  planExpiresAt: string | null
  whatsappAvailable: boolean
  linkedChannels: Channel[]
}

/** Kedua pertanyaan bisa dilewati, jadi keduanya opsional. */
export type OnboardingNeed = "reminders" | "tasks" | "notes" | "files"

export interface SurveyInput {
  needs?: OnboardingNeed[]
  persona?: UserPersona
}

export interface TelegramLinkOffer {
  /** Sekaligus payload `/start`; deep link-nya sudah membawa ini. */
  code: string
  deepLink: string
  expiresAt: string
}

export interface WhatsAppLinkOffer {
  /** `SATSY-XXXX`, diketik pengguna di WhatsApp. */
  code: string
  /** Nomor tujuan. Satsy tidak pernah mengirim pesan lebih dulu (F01 §4.8). */
  phoneNumber: string
  expiresAt: string
}

export interface ChannelSelection {
  /** Diterbitkan lebih dulu karena deep link-nya seketika (F01 §4.5). */
  telegram: TelegramLinkOffer | null
  whatsapp: WhatsAppLinkOffer | null
  /** True kalau pengguna memilih dua-duanya: tawaran WhatsApp ditahan sampai
   *  capture pertama berhasil, dan kode 15 menit yang terbit sekarang akan mati
   *  sebelum sampai ke sana. */
  whatsappDeferred: boolean
}

export interface ChannelLink {
  id: string
  channel: Channel
  /** Nomor WhatsApp atau username publik Telegram, jika tersedia. */
  displayIdentity: string | null
  linkedAt: string | null
}

export interface CalendarConnection {
  available: boolean
  entitled: boolean
  connected: boolean
  writeEnabled: boolean
  accountEmail: string | null
  status: "active" | "needs_reauth" | "disconnected" | "paused" | null
  lastSyncedAt: string | null
}

/* ── Lampiran (F10 §5, "File") ─────────────────────────────────────────── */

export const ATTACHMENT_KINDS = ["audio", "image", "document", "link"] as const
export type AttachmentKind = (typeof ATTACHMENT_KINDS)[number]

export const ATTACHMENT_SORTS = ["newest", "oldest", "largest", "name"] as const
export type AttachmentSort = (typeof ATTACHMENT_SORTS)[number]

export type ExtractionStatus = "pending" | "done" | "failed" | "skipped"

/** Folder yang selalu ada — tempat Satsy menaruh kiriman dan hasil tools. */
export const SYSTEM_FOLDERS = [
  "audio",
  "image",
  "document",
  "link",
  "finance",
  "tools",
] as const
export type SystemFolder = (typeof SYSTEM_FOLDERS)[number]

export interface Folder {
  id: string
  name: string
  parentId: string | null
  /** Terisi pada folder bawaan; folder itu tidak bisa diubah. */
  systemKind: SystemFolder | null
  /** Berkas yang langsung ada di folder ini, tidak termasuk subfolder. */
  fileCount: number
  createdAt: string
  updatedAt: string
  /** Hanya terisi di daftar sampah. */
  deletedAt: string | null
}

export interface FolderList {
  folders: Folder[]
}

export interface Attachment {
  id: string
  kind: AttachmentKind
  /** Folder tempat berkas ini disimpan. */
  folderId: string | null
  /** Tautan berbagi, kalau sudah dibuat. Null berarti privat. */
  shareUrl: string | null
  sharedAt: string | null
  filename: string
  mimeType: string
  /** Nol untuk tautan, yang tidak punya berkas di mana pun. */
  sizeBytes: number
  durationSeconds: number | null
  extractionStatus: ExtractionStatus
  /** Kode alasan ditolak: too_long, too_large, energy, storage_full, unsupported, unavailable. */
  extractionError: string | null
  excerpt: string | null
  /** Ringkasan singkat hasil pembacaan file, bukan instruksi pengguna. */
  description: string | null
  /** Jenis isi yang terdeteksi; tidak pernah mengotorisasi tindakan. */
  detectedType:
    | "receipt"
    | "invoice"
    | "identity_document"
    | "contract"
    | "report"
    | "form"
    | "table"
    | "screenshot"
    | "photo"
    | "document"
    | "other"
    | null
  /** Caption asli yang ditulis pengguna. */
  sourceCaption: string | null
  truncated: boolean
  /** Alamatnya sendiri, untuk tautan. */
  url: string | null
  /** False kalau tidak ada yang pernah diunggah — berkas ditolak, atau tautan. */
  downloadable: boolean
  itemId: string | null
  sourceMessageId: string | null
  createdAt: string
}

export interface AttachmentPage {
  attachments: Attachment[]
  total: number
  limit: number
  offset: number
}

export interface AttachmentsQuery {
  kind?: AttachmentKind
  /** Id folder, atau "root" untuk berkas yang tidak ada di folder mana pun. */
  folderId?: string
  search?: string
  sort?: AttachmentSort
  limit?: number
  offset?: number
}

export interface ShareLink {
  url: string | null
  sharedAt: string | null
}

/** Yang dilihat orang yang cuma pegang tautannya. */
export interface SharedFile {
  filename: string
  kind: AttachmentKind
  mimeType: string
  sizeBytes: number
  sharedAt: string
}

export interface AttachmentUrl {
  url: string
  expiresAt: string
}

/* ── Pencarian memori (F06, F10 §5) ────────────────────────────────────── */

export type MemoryKind =
  "fact" | "preference" | "document_chunk" | "event_log" | "note"

export interface MemoryNote {
  id: string
  kind: MemoryKind
  title: string
  content: string
  importance: number
  tags: string[]
  createdAt: string
  updatedAt: string
}

export interface MemoryNotePage {
  notes: MemoryNote[]
  total: number
  limit: number
  offset: number
}

export interface MemoryNotesQuery {
  q?: string
  limit?: number
  offset?: number
}

export interface MemoryNoteInput {
  title: string
  content: string
  importance?: number
  tags?: string[]
}

export interface MemoryHit {
  id: string
  content: string
  summary: string | null
  kind: MemoryKind
  importance: number
  tags: string[]
  sourceAttachmentId: string | null
  sourceItemId: string | null
  createdAt: string
  score: number
}

export interface MemorySearch {
  query: string
  hits: MemoryHit[]
}

/* ── Energy dan langganan (F11) ────────────────────────────────────────── */

export type PlanTier = "free" | "small" | "pro" | "max"

/**
 * Energy bulan ini. Satu energy = satu pesan yang dijawab AI, entah diketik,
 * voice note, atau file. Pengingat yang berbunyi dan apa pun yang dikerjakan
 * di dashboard tidak memakai energy.
 */
export interface EnergySummary {
  /** Tingkat yang berlaku sekarang. */
  tier: PlanTier
  /** Bulan berjalan di zona waktu pengguna, format YYYY-MM-01. */
  period: string
  /** Tanggal energy penuh lagi, format YYYY-MM-DD di zona waktu pengguna. */
  refillsOn: string
  limit: number
  purchased: number
  spent: number
  remaining: number
}

export interface StorageSummary {
  usedBytes: number
  limitBytes: number
}

/* ── PDF tools (PDF01–PDF12) ───────────────────────────────────────────── */

export type PdfOperation =
  | "PDF01"
  | "PDF02"
  | "PDF03"
  | "PDF04"
  | "PDF05"
  | "PDF06"
  | "PDF07"
  | "PDF08"
  | "PDF09"
  | "PDF10"
  | "PDF11"
  | "PDF12"

export interface PdfCapability {
  id: PdfOperation
  name: string
  description: string
  accepts: string
  produces: string
}

export interface PdfJobFile {
  id: string
  filename: string
  mimeType: string
  sizeBytes: number
  downloadable: boolean
}

export interface PdfJob {
  id: string
  operation: PdfOperation
  status: "running" | "succeeded" | "partial" | "failed"
  parameters: Record<string, unknown>
  inputs: PdfJobFile[]
  outputs: PdfJobFile[]
  errorCode: string | null
  note: string | null
  inputBytes: number
  outputBytes: number
  createdAt: string
  updatedAt: string
}

export type BillingPlan =
  | "small_monthly"
  | "small_yearly"
  | "pro_monthly"
  | "pro_yearly"
  | "max_monthly"
  | "max_yearly"
export type BillingPeriod = "monthly" | "yearly"
export type SubscriptionStatus = "active" | "past_due" | "expired"

export interface Subscription {
  plan: BillingPlan
  status: SubscriptionStatus
  currentPeriodEnd: string
  /** Dibatalkan tanpa refund: berhenti di `currentPeriodEnd`, tanpa masa tenggang. */
  cancelAtPeriodEnd: boolean
}

/** Pro ke Max dengan periode yang sama: bayar selisih untuk sisa harinya saja. */
export interface UpgradeQuote {
  plan: BillingPlan
  amountIdr: number
  /** Tidak berubah oleh upgrade. */
  activeUntil: string
}

/** Cara bayar dikelompokkan menurut apa yang dilakukan orangnya. */
export type PaymentGroup = "qris" | "virtual_account" | "ewallet" | "retail"

/** Satu channel Tripay yang sedang aktif. `code` yang dikirim saat checkout. */
export interface PaymentChannel {
  code: string
  name: string
  group: PaymentGroup
  iconUrl: string | null
  minAmount: number | null
  maxAmount: number | null
}

export type PaymentStatus =
  "pending" | "paid" | "failed" | "expired" | "refunded"

export interface PaymentInstruction {
  title: string
  steps: string[]
}

export interface Payment {
  id: string
  plan: BillingPlan
  /** `upgrade` membeli Max untuk sisa periode Pro, bukan periode baru. */
  kind: "purchase" | "upgrade" | "energy"
  energyUnits: number | null
  amountIdr: number
  status: PaymentStatus
  /** Kode channel, huruf kecil: `qris2`, `briva`. */
  method: string
  paymentName: string | null
  qrUrl: string | null
  /** Nomor virtual account atau kode bayar gerai. */
  payCode: string | null
  /** Halaman bayar Tripay — satu-satunya jalan untuk e-wallet. */
  checkoutUrl: string | null
  instructions: PaymentInstruction[]
  /** Nomor tagihan satsy, yang ditulis di email bukti bayar. */
  invoice: string
  reference: string | null
  expiresAt: string
  paidAt: string | null
  createdAt: string
}

export interface BillingSummary {
  /** False kalau payment gateway belum disetel di server ini. */
  configured: boolean
  prices: Record<BillingPlan, number>
  subscription: Subscription | null
  /** Ada selama pengguna Pro bisa naik ke Max tanpa mengganti periodenya. */
  upgrade: UpgradeQuote | null
  /**
   * Kapan file paling lama dihapus kalau total file masih melebihi 50 MB
   * setelah akun turun ke Gratis. Null kalau semuanya muat.
   */
  storagePurgeAt: string | null
  energy: EnergySummary
  storage: StorageSummary
}
