import "server-only"

import { cookies, headers } from "next/headers"
import { cache } from "react"

import {
  preferredLocale,
  PUBLIC_LOCALE_COOKIE,
  type SupportedLocale,
} from "@/lib/i18n"

export const requestLocale = cache(async (): Promise<SupportedLocale> => {
  const [cookieStore, headerStore] = await Promise.all([cookies(), headers()])

  return preferredLocale(
    cookieStore.get(PUBLIC_LOCALE_COOKIE)?.value,
    headerStore.get("accept-language")
  )
})
