/**
 * Isi paket dipakai di dua tempat: halaman depan dan layar pilih paket di
 * onboarding. Satu definisi supaya keduanya tidak pernah menjanjikan hal yang
 * berbeda (F11 §2).
 */

import { translate, type SupportedLocale } from "@/lib/i18n"

export interface PlanCopy {
  name: string
  price: string
  priceNote: string
  features: string[]
}

export const FREE_PLAN: PlanCopy = {
  name: "Gratis",
  price: "Rp0",
  priceNote: "Buat mulai merapikan hari",
  features: [
    "Telegram saja",
    "20 catatan per bulan",
    "10 pengingat aktif",
    "Memori 30 hari",
    "Tanpa lampiran",
  ],
}

export const PRO_PLAN: PlanCopy = {
  name: "Pro",
  price: "Rp29.000",
  priceNote: "per bulan jika lanjut berlangganan",
  features: [
    "Telegram dan WhatsApp",
    "Catatan tanpa batas",
    "Pengingat tanpa batas",
    "Voice note 1 jam per bulan",
    "Memori permanen",
    "Lampiran 2 GB",
  ],
}

export function plansFor(locale: SupportedLocale): {
  free: PlanCopy
  pro: PlanCopy
} {
  if (locale === "id-ID") return { free: FREE_PLAN, pro: PRO_PLAN }

  return {
    free: {
      name: translate(locale, "Gratis", "Free"),
      price: "Rp0",
      priceNote: translate(
        locale,
        "Buat mulai merapikan hari",
        "To start organizing your day"
      ),
      features: [
        "Telegram only",
        "20 notes per month",
        "10 active reminders",
        "30-day memory",
        "No attachments",
      ],
    },
    pro: {
      name: "Pro",
      price: "Rp29,000",
      priceNote: "per month if you continue your subscription",
      features: [
        "Telegram and WhatsApp",
        "Unlimited notes",
        "Unlimited reminders",
        "1 hour of voice notes per month",
        "Permanent memory",
        "2 GB of attachments",
      ],
    },
  }
}
