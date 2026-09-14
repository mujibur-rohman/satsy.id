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
import { LandingTasks } from "@/components/landing/landing-tasks"
import { LandingFileTools } from "@/components/landing/landing-file-tools"
import { LandingSecurity } from "@/components/landing/landing-security"
import { LandingFaq } from "@/components/landing/landing-faq"
import { homeUrlFor, loadSession } from "@/lib/auth/guard"
import { requestLocale } from "@/lib/i18n-server"
import { getQueryClient } from "@/lib/query/client"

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
        <LandingHeader locale={locale} />

        <main>
          {authError ? (
            <AuthErrorNotice reason={authError} locale={locale} />
          ) : null}
          <LandingHero locale={locale} />
          <LandingHowItWorks locale={locale} />
          <LandingReminders locale={locale} />
          <LandingTasks locale={locale} />
          <LandingFileTools />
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
