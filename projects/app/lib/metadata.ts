import "server-only"

import type { Metadata } from "next"
import { cache } from "react"

import { authApi } from "@/lib/api/auth"
import { supportedLocale, translate } from "@/lib/i18n"
import { requestLocale } from "@/lib/i18n-server"
import { PRIVATE_ROBOTS } from "@/lib/seo"

const currentAccount = cache(() => authApi.me().catch(() => null))

export async function localizedAccountMetadata(
  indonesianTitle: string,
  englishTitle: string
): Promise<Metadata> {
  const user = await currentAccount()
  const locale = user ? supportedLocale(user.locale) : await requestLocale()

  return {
    title: translate(locale, indonesianTitle, englishTitle),
    robots: PRIVATE_ROBOTS,
  }
}
