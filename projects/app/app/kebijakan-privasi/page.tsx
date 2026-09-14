import type { Metadata } from "next"

import { LegalDocumentView } from "@/components/legal/legal-document-view"
import { PublicPage } from "@/components/public-page"
import { translate } from "@/lib/i18n"
import { requestLocale } from "@/lib/i18n-server"
import { ROUTES } from "@/lib/routes"
import { publicPageMetadata } from "@/lib/seo"
import { PRIVACY_POLICY } from "@/lib/legal/privacy-policy"

export async function generateMetadata(): Promise<Metadata> {
  const locale = await requestLocale()

  return publicPageMetadata({
    locale,
    path: ROUTES.privacyPolicy,
    title: translate(locale, ...PRIVACY_POLICY.title),
    description: translate(
      locale,
      "Data apa yang dikumpulkan Satsy, untuk apa, siapa yang ikut memprosesnya, dan cara kamu mengendalikannya.",
      "What data Satsy collects, why, who else processes it, and how you stay in control."
    ),
  })
}

export default async function PrivacyPolicyPage() {
  const locale = await requestLocale()

  return (
    <PublicPage locale={locale}>
      <LegalDocumentView document={PRIVACY_POLICY} locale={locale} />
    </PublicPage>
  )
}
