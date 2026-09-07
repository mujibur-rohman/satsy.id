"use client"

import * as React from "react"

import { LocaleProvider } from "@/components/locale-provider"
import { useSession } from "@/hooks/use-session"
import { supportedLocale } from "@/lib/i18n"
import { savePublicLocale } from "@/lib/i18n-client"

export function AccountLocaleProvider({
  initialLocale,
  children,
}: {
  initialLocale: string
  children: React.ReactNode
}) {
  const { user } = useSession()
  const locale = supportedLocale(user?.locale ?? initialLocale)

  React.useEffect(() => savePublicLocale(locale), [locale])

  return <LocaleProvider locale={locale}>{children}</LocaleProvider>
}
