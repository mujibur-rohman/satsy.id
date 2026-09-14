import type { Metadata } from "next"

import { AboutView } from "@/components/about/about-view"
import { PublicPage } from "@/components/public-page"
import { translate } from "@/lib/i18n"
import { requestLocale } from "@/lib/i18n-server"
import { ROUTES } from "@/lib/routes"
import { publicPageMetadata } from "@/lib/seo"

export async function generateMetadata(): Promise<Metadata> {
  const locale = await requestLocale()

  return publicPageMetadata({
    locale,
    path: ROUTES.about,
    title: translate(locale, "Tentang kami", "About us"),
    description: translate(
      locale,
      "Kenapa Satsy dibuat, kenapa maskotnya tupai, dan hal-hal yang kami pegang saat membangunnya.",
      "Why Satsy exists, why its mascot is a squirrel, and what we hold on to while building it."
    ),
  })
}

export default async function AboutPage() {
  const locale = await requestLocale()

  return (
    <PublicPage locale={locale}>
      <AboutView locale={locale} />
    </PublicPage>
  )
}
