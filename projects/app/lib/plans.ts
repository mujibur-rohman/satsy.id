/**
 * Isi paket dipakai di tiga tempat: halaman depan, layar pilih paket di
 * onboarding, dan halaman langganan. Satu definisi supaya ketiganya tidak
 * pernah menjanjikan hal yang berbeda (F11 §2).
 */

import { translate, type SupportedLocale } from "@/lib/i18n"

export type PlanTier = "free" | "pro" | "max"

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
  priceNote: "Buat mulai merapikan hari",
  features: [
    "Telegram saja",
    "3 pengingat dan 3 tugas per hari",
    "3 acara per bulan",
    "5 catatan, permanen",
    "3 kontak",
    "Belum bisa file dan voice note",
  ],
}

export const PRO_PLAN: PlanCopy = {
  tier: "pro",
  name: "Pro",
  price: "Rp29.000",
  priceNote: "per bulan",
  yearly: "Rp249.000 per tahun — hemat 28%",
  features: [
    "Telegram dan WhatsApp",
    "Pengingat tanpa batas",
    "15 tugas per hari",
    "10 acara per bulan",
    "50 catatan, permanen",
    "Kontak tanpa batas",
    "Voice note dan file 15 GB",
    "Sinkron Google Calendar",
  ],
}

export const MAX_PLAN: PlanCopy = {
  tier: "max",
  name: "Max",
  price: "Rp49.000",
  priceNote: "per bulan",
  yearly: "Rp419.000 per tahun — hemat 29%",
  features: [
    "Semua yang ada di Pro",
    "Pengingat, tugas, dan acara tanpa batas",
    "Catatan tanpa batas",
    "File 35 GB",
    "Satsy bisa dimasukkan ke grup WhatsApp dan Telegram (segera)",
    "PDF tools (segera)",
  ],
}

const EN_PLANS: Record<PlanTier, PlanCopy> = {
  free: {
    tier: "free",
    name: "Free",
    price: "Rp0",
    priceNote: "To start organizing your day",
    features: [
      "Telegram only",
      "3 reminders and 3 tasks a day",
      "3 events a month",
      "5 notes, permanent",
      "3 contacts",
      "No files or voice notes yet",
    ],
  },
  pro: {
    tier: "pro",
    name: "Pro",
    price: "Rp29,000",
    priceNote: "per month",
    yearly: "Rp249,000 a year — save 28%",
    features: [
      "Telegram and WhatsApp",
      "Unlimited reminders",
      "15 tasks a day",
      "10 events a month",
      "50 notes, permanent",
      "Unlimited contacts",
      "Voice notes and 15 GB of files",
      "Google Calendar sync",
    ],
  },
  max: {
    tier: "max",
    name: "Max",
    price: "Rp49,000",
    priceNote: "per month",
    yearly: "Rp419,000 a year — save 29%",
    features: [
      "Everything in Pro",
      "Unlimited reminders, tasks, and events",
      "Unlimited notes",
      "35 GB of files",
      "Satsy can join your WhatsApp and Telegram groups (soon)",
      "PDF tools (soon)",
    ],
  },
}

export function plansFor(locale: SupportedLocale): {
  free: PlanCopy
  pro: PlanCopy
  max: PlanCopy
} {
  if (locale === "id-ID") return { free: FREE_PLAN, pro: PRO_PLAN, max: MAX_PLAN }

  return EN_PLANS
}

/** Nama paket buat ditampilkan di tempat sempit, mis. ringkasan langganan. */
export function planName(
  plan: string | undefined,
  locale: SupportedLocale
): string {
  if (plan === "max") return "Max"
  if (plan === "pro") return "Pro"
  if (plan === "trial") return translate(locale, "Trial Pro", "Pro trial")

  return translate(locale, "Gratis", "Free")
}
