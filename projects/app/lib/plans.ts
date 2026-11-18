import { UI_FEATURES } from "@/lib/ui-features"
/**
 * Isi paket dipakai di tiga tempat: halaman depan, layar pilih paket di
 * onboarding, dan halaman langganan. Satu definisi supaya ketiganya tidak
 * pernah menjanjikan hal yang berbeda (F11 §2).
 */

import { translate, type SupportedLocale } from "@/lib/i18n"

export type PlanTier = "free" | "small" | "pro" | "max"

export interface PlanCopy {
  tier: PlanTier
  name: string
  price: string
  priceNote: string
  /** Harga tahunan, kalau paketnya punya. */
  yearly?: string
  features: string[]
}

export const FREE_PLAN: PlanCopy = {
  tier: "free",
  name: "Gratis",
  price: "Rp0",
  priceNote: "Buat harimu teratur",
  features: [
    "0 energy bulanan · isi ulang bila perlu",
    "Penyimpanan file 50 MB",
    ...(UI_FEATURES.googleCalendar ? ["Sinkron Google Calendar"] : []),
    "Pengingat lewat Telegram",
    "Kelola semua fitur lewat dashboard",
  ],
}

export const PRO_PLAN: PlanCopy = {
  tier: "pro",
  name: "Pro",
  price: "Rp29.000",
  priceNote: "per bulan",
  yearly: "Rp249.000 per tahun — hemat 28%",
  features: [
    "300 energy per bulan",
    "Penyimpanan file 15 GB",
    "WhatsApp dan Telegram",
    ...(UI_FEATURES.googleCalendar ? ["Sinkron Google Calendar"] : []),
    "Akses semua fitur",
  ],
}

export const SMALL_PLAN: PlanCopy = {
  tier: "small",
  name: "Small",
  price: "Rp15.000",
  priceNote: "per bulan",
  yearly: "Rp150.000 per tahun — hemat 17%",
  features: [
    "100 energy per bulan",
    "Penyimpanan file 5 GB",
    "WhatsApp dan Telegram",
    ...(UI_FEATURES.googleCalendar ? ["Sinkron Google Calendar"] : []),
    "Akses semua fitur",
  ],
}

export const MAX_PLAN: PlanCopy = {
  tier: "max",
  name: "Max",
  price: "Rp49.000",
  priceNote: "per bulan",
  yearly: "Rp419.000 per tahun — hemat 29%",
  features: [
    "1.000 energy per bulan",
    "Penyimpanan file 35 GB",
    "Akses semua fitur",
    "Koneksi Grup Telegram dan Whatsapp",
    "Akses fitur baru lebih awal",
  ],
}

/**
 * Satu kalimat yang menjelaskan energy, dipakai di bawah setiap daftar paket.
 * Tanpanya "100 energy" cuma angka tanpa satuan.
 */
export function energyExplainer(locale: SupportedLocale): string {
  return translate(
    locale,
    "1 energy = 1 pesan, entah chat, voice note, atau file. Pengingat yang berbunyi dan semua yang kamu atur di dashboard tidak memakai energy.",
    "1 energy = 1 message, whether it is a chat, a voice note, or a file. Reminders going off and anything you do in the dashboard cost no energy."
  )
}

const EN_PLANS: Record<PlanTier, PlanCopy> = {
  free: {
    tier: "free",
    name: "Free",
    price: "Rp0",
    priceNote: "To start organizing your day",
    features: [
      "0 monthly energy · top up when needed",
      "50 MB of file storage",
      ...(UI_FEATURES.googleCalendar ? ["Google Calendar sync"] : []),
      "Reminders on Telegram",
      "Manage every feature in the dashboard",
    ],
  },
  small: {
    tier: "small",
    name: "Small",
    price: "Rp15,000",
    priceNote: "per month",
    yearly: "Rp150,000 a year — save 17%",
    features: [
      "100 energy a month",
      "5 GB of file storage",
      "WhatsApp and Telegram",
      ...(UI_FEATURES.googleCalendar ? ["Google Calendar sync"] : []),
      "Access to all features",
    ],
  },
  pro: {
    tier: "pro",
    name: "Pro",
    price: "Rp29,000",
    priceNote: "per month",
    yearly: "Rp249,000 a year — save 28%",
    features: [
      "300 energy a month",
      "15 GB of file storage",
      "WhatsApp and Telegram",
      ...(UI_FEATURES.googleCalendar ? ["Google Calendar sync"] : []),
      "Access to all features",
    ],
  },
  max: {
    tier: "max",
    name: "Max",
    price: "Rp49,000",
    priceNote: "per month",
    yearly: "Rp419,000 a year — save 29%",
    features: [
      "1,000 energy a month",
      "35 GB of file storage",
      "Access to all features",
      "Connection to Telegram and WhatsApp groups",
      "Early access to new features",
    ],
  },
}

export function plansFor(locale: SupportedLocale): {
  free: PlanCopy
  small: PlanCopy
  pro: PlanCopy
  max: PlanCopy
} {
  if (locale === "id-ID")
    return { free: FREE_PLAN, small: SMALL_PLAN, pro: PRO_PLAN, max: MAX_PLAN }

  return EN_PLANS
}

/** Nama paket buat ditampilkan di tempat sempit, mis. ringkasan langganan. */
export function planName(
  plan: string | undefined,
  locale: SupportedLocale
): string {
  if (plan === "max") return "Max"
  if (plan === "pro") return "Pro"
  if (plan === "small") return "Small"

  return translate(locale, "Gratis", "Free")
}
