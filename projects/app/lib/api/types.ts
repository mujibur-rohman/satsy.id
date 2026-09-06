/**
 * Cerminan DTO milik REST API. Kalau DTO di projects/api berubah, berkas ini
 * ikut berubah — tidak ada pembangkitan otomatis untuk sekarang.
 */

export const ITEM_KINDS = [
  "reminder",
  "task",
  "note",
  "event",
  "contact",
] as const
export type ItemKind = (typeof ITEM_KINDS)[number]

export const ITEM_STATUSES = [
  "active",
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
  title: string
  body: string | null
  dueAt: string | null
  endsAt: string | null
  allDay: boolean
  recurrence: string | null
  recurrenceUntil: string | null
  priority: number | null
  tags: string[]
  targetContactId: string | null
  targetLabel: string | null
  snoozedUntil: string | null
  completedAt: string | null
  sourceMessageId: string | null
  createdBy: ItemCreator
  createdAt: string
  updatedAt: string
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
  q?: string
  limit?: number
  offset?: number
}

export interface CreateItemInput {
  kind: ItemKind
  title: string
  body?: string | null
  dueAt?: string | null
  endsAt?: string | null
  allDay?: boolean
  recurrence?: string | null
  priority?: number | null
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

export type UserPlan = "free" | "plus" | "pro"

export interface CurrentUser {
  id: string
  email: string
  displayName: string | null
  /** Zona waktu IANA, misalnya `Asia/Jakarta`. */
  timezone: string
  locale: string
  plan: UserPlan
  planExpiresAt: string | null
  primaryChannel: Channel
  /** Null selama pengguna masih di onboarding (F01 §4). */
  onboardedAt: string | null
}

/* ---------------------------------------------------------------------------
   Onboarding (F01 §4) — empat layar berurutan: survei, paket, proaktif, kanal.
--------------------------------------------------------------------------- */

export const ONBOARDING_STEPS = [
  "survey",
  "plan",
  "proactive",
  "channels",
] as const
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
  trialAvailable: boolean
  whatsappAvailable: boolean
  proactiveEnabled: boolean
  linkedChannels: Channel[]
}

/** Kedua pertanyaan bisa dilewati, jadi keduanya opsional. */
export interface SurveyInput {
  useCase?: UseCase
  role?: UserRole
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
  /** Disamarkan: dashboard menampilkan akun mana yang tertaut, bukan id penuhnya. */
  maskedIdentity: string
  linkedAt: string | null
}
