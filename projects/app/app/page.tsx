import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { HydrationBoundary, dehydrate } from "@tanstack/react-query"

import { AuthErrorNotice } from "@/components/landing/auth-error-notice"
import { LandingCta } from "@/components/landing/landing-cta"
import { LandingFooter } from "@/components/landing/landing-footer"
import { LandingHeader } from "@/components/landing/landing-header"
import { LandingHero } from "@/components/landing/landing-hero"
import { LandingHowItWorks } from "@/components/landing/landing-how-it-works"
import { LandingPricing } from "@/components/landing/landing-pricing"
import { LandingReminders } from "@/components/landing/landing-reminders"
import { LandingEvents } from "@/components/landing/landing-events"
import { LandingTasks } from "@/components/landing/landing-tasks"
import { LandingFiles } from "@/components/landing/landing-files"
import { LandingNotes } from "@/components/landing/landing-notes"
import { LandingFinance } from "@/components/landing/landing-finance"
import { LandingSecurity } from "@/components/landing/landing-security"
import { LandingFaq } from "@/components/landing/landing-faq"
import { LandingStructuredData } from "@/components/landing/landing-structured-data"
import { homeUrlFor, loadSession } from "@/lib/auth/guard"
import { requestLocale } from "@/lib/i18n-server"
import { getQueryClient } from "@/lib/query/client"
import { ROUTES } from "@/lib/routes"
import { publicPageMetadata } from "@/lib/seo"
import { siteDescription } from "@/lib/site"

export async function generateMetadata(): Promise<Metadata> {
  const locale = await requestLocale()

  return publicPageMetadata({
    locale,
    path: ROUTES.landing,
    description: siteDescription(locale),
  })
}

/**
 * Halaman depan, terbuka untuk siapa pun — termasuk pengguna yang sudah masuk.
 * Yang menyesuaikan cuma ajakannya (`SignInCta`), bukan halamannya.
 */
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const params = await searchParams
  const locale = await requestLocale()
  const queryClient = getQueryClient()
  const user = await loadSession(queryClient)

  // Baru balik dari Google. Param itu cuma penanda "ini kunjungan sesudah
  // masuk"; tujuannya diambil dari sesi, lalu paramnya dibuang dari URL.
  if (params.signed_in) {
    redirect(homeUrlFor(user))
  }

  const authError =
    typeof params.auth_error === "string" ? params.auth_error : null

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <div className="landing-page bg-background">
        <LandingStructuredData locale={locale} />
        <LandingHeader locale={locale} />

        <main>
          {authError ? (
            <AuthErrorNotice reason={authError} locale={locale} />
          ) : null}
          <LandingHero locale={locale} />
          <LandingHowItWorks locale={locale} />
          <LandingReminders locale={locale} />
          <LandingFinance locale={locale} />
          <LandingEvents locale={locale} />
          <LandingTasks locale={locale} />
          <LandingFiles locale={locale} />
          <LandingNotes locale={locale} />
          <LandingPricing locale={locale} />
          <LandingSecurity locale={locale} />
          <LandingFaq locale={locale} />
          <LandingCta locale={locale} />
        </main>

        <LandingFooter locale={locale} />
      </div>
    </HydrationBoundary>
  )
}
