import type { Metadata } from "next"

import { LegalDocumentView } from "@/components/legal/legal-document-view"
import { PublicPage } from "@/components/public-page"
import { translate } from "@/lib/i18n"
import { requestLocale } from "@/lib/i18n-server"
import { ROUTES } from "@/lib/routes"
import { publicPageMetadata } from "@/lib/seo"
import { TERMS } from "@/lib/legal/terms"

export async function generateMetadata(): Promise<Metadata> {
  const locale = await requestLocale()

  return publicPageMetadata({
    locale,
    path: ROUTES.terms,
    title: translate(locale, ...TERMS.title),
    description: translate(
      locale,
      "Aturan pemakaian Satsy, termasuk paket, pembayaran, pengembalian dana, dan batas tanggung jawab.",
      "The rules for using Satsy, including plans, payment, refunds, and limitation of liability."
    ),
  })
}

export default async function TermsPage() {
  const locale = await requestLocale()

  return (
    <PublicPage locale={locale}>
      <LegalDocumentView document={TERMS} locale={locale} />
    </PublicPage>
  )
}
