"use client"

import * as React from "react"

import {
  htmlLanguage,
  supportedLocale,
  translate,
  type SupportedLocale,
} from "@/lib/i18n"

interface LocaleContextValue {
  locale: SupportedLocale
  isEnglish: boolean
  t: (indonesian: string, english: string) => string
}

const LocaleContext = React.createContext<LocaleContextValue | null>(null)

export function LocaleProvider({
  locale,
  syncDocumentLanguage = true,
  children,
}: {
  locale: string | null | undefined
  syncDocumentLanguage?: boolean
  children: React.ReactNode
}) {
  const normalized = supportedLocale(locale)

  React.useEffect(() => {
    if (syncDocumentLanguage) {
      document.documentElement.lang = htmlLanguage(normalized)
    }
  }, [normalized, syncDocumentLanguage])

  const value = React.useMemo<LocaleContextValue>(
    () => ({
      locale: normalized,
      isEnglish: normalized === "en-US",
      t: (indonesian, english) => translate(normalized, indonesian, english),
    }),
    [normalized]
  )

  return <LocaleContext value={value}>{children}</LocaleContext>
}

export function useI18n(): LocaleContextValue {
  const value = React.use(LocaleContext)
  if (!value) throw new Error("useI18n must be used inside LocaleProvider")
  return value
}
