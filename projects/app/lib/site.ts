/**
 * Identitas situs untuk SEO: URL absolut, nama, dan copy yang dibaca mesin
 * pencari. Copy di sini ditulis untuk hasil pencarian — pendek, memuat kata
 * yang dicari orang ("asisten pribadi", "WhatsApp", "Telegram", "pengingat").
 */

import { translate, type SupportedLocale } from "@/lib/i18n"

/** Alamat produksi. Bisa ditimpa untuk staging lewat NEXT_PUBLIC_SITE_URL. */
export const SITE_URL = new URL(
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://satsy.id"
)

export const SITE_NAME = "Satsy"

export function siteTitle(locale: SupportedLocale): string {
  return translate(
    locale,
    "Satsy: asisten pribadi AI di WhatsApp dan Telegram",
    "Satsy: your AI personal assistant on WhatsApp and Telegram"
  )
}

export function siteDescription(locale: SupportedLocale): string {
  return translate(
    locale,
    "Atur pengingat, tugas, jadwal, catatan, dan file lewat chat WhatsApp atau Telegram. Satsy yang ingat dan mengabari kamu. Gratis buat mulai.",
    "Manage reminders, tasks, schedules, notes, and files by chatting on WhatsApp or Telegram. Satsy remembers and follows up. Free to start."
  )
}

/** Format Open Graph: `id_ID`, bukan `id-ID`. */
export function ogLocale(locale: SupportedLocale): string {
  return locale.replace("-", "_")
}
