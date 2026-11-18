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
    "Satsy, asisten AI untuk pengingat, keuangan, acara, tugas, file, dan catatan lewat chat. Dashboard gratis, tambah energy untuk asisten AI.",
    "Satsy, your AI assistant for reminders, finances, events, tasks, files, and notes in chat. Start with the free dashboard and add energy for AI chat."
  )
}

/** Format Open Graph: `id_ID`, bukan `id-ID`. */
export function ogLocale(locale: SupportedLocale): string {
  return locale.replace("-", "_")
}
