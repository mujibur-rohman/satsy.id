export const SUPPORTED_LOCALES = ["id-ID", "en-US"] as const
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number]
export const PUBLIC_LOCALE_COOKIE = "satsy_locale"

export function supportedLocale(
  locale: string | null | undefined
): SupportedLocale {
  return locale?.toLowerCase().startsWith("en") ? "en-US" : "id-ID"
}

export function preferredLocale(
  savedLocale: string | null | undefined,
  acceptLanguage: string | null | undefined
): SupportedLocale {
  const saved = SUPPORTED_LOCALES.find(
    (locale) => locale.toLowerCase() === savedLocale?.toLowerCase()
  )

  return saved ?? supportedLocale(acceptLanguage)
}

export function htmlLanguage(locale: SupportedLocale): "id" | "en" {
  return locale === "en-US" ? "en" : "id"
}

export function translate(
  locale: SupportedLocale,
  indonesian: string,
  english: string
): string {
  return locale === "en-US" ? english : indonesian
}

export function formatDate(
  value: Date | string | number,
  locale: SupportedLocale,
  options: Intl.DateTimeFormatOptions
): string {
  return new Intl.DateTimeFormat(locale, options).format(new Date(value))
}

export function formatNumber(
  value: number,
  locale: SupportedLocale,
  options?: Intl.NumberFormatOptions
): string {
  return new Intl.NumberFormat(locale, options).format(value)
}
