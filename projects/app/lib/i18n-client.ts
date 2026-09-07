"use client"

import { PUBLIC_LOCALE_COOKIE, type SupportedLocale } from "@/lib/i18n"

const COOKIE_MAX_AGE = 60 * 60 * 24 * 365

export function savePublicLocale(locale: SupportedLocale): void {
  document.cookie = `${PUBLIC_LOCALE_COOKIE}=${locale}; Path=/; Max-Age=${COOKIE_MAX_AGE}; SameSite=Lax`
}
