import { redirect } from "next/navigation"
import { HydrationBoundary, dehydrate } from "@tanstack/react-query"

import { AuthErrorNotice } from "@/components/landing/auth-error-notice"
import { LandingCta } from "@/components/landing/landing-cta"
import { LandingFeatures } from "@/components/landing/landing-features"
import { LandingFooter } from "@/components/landing/landing-footer"
import { LandingHeader } from "@/components/landing/landing-header"
import { LandingHero } from "@/components/landing/landing-hero"
import { LandingHowItWorks } from "@/components/landing/landing-how-it-works"
import { LandingPricing } from "@/components/landing/landing-pricing"
import { homeUrlFor, loadSession } from "@/lib/auth/guard"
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
      <LandingHeader />

      <main>
        {authError ? <AuthErrorNotice reason={authError} /> : null}
        <LandingHero />
        <LandingHowItWorks />
        <LandingFeatures />
        <LandingPricing />
        <LandingCta />
      </main>

      <LandingFooter />
    </HydrationBoundary>
  )
}
