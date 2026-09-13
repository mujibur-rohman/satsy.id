import { redirect } from "next/navigation"
import { HydrationBoundary, dehydrate } from "@tanstack/react-query"

import { AccountLocaleProvider } from "@/components/account-locale-provider"
import { CheckoutView } from "@/components/checkout/checkout-view"
import { loadSession } from "@/lib/auth/guard"
import { parseCheckoutParams } from "@/lib/checkout"
import { localizedAccountMetadata } from "@/lib/metadata"
import { getQueryClient } from "@/lib/query/client"
import { billingQuery, onboardingQuery } from "@/lib/query/options"
import { ROUTES } from "@/lib/routes"

export const generateMetadata = () =>
  localizedAccountMetadata("Selesaikan langganan", "Finish subscribing")

/**
 * Di luar grup `(app)` dengan sengaja: halaman ini dibuka dari dua tempat —
 * layar pilih paket di onboarding dan halaman Langganan — dan penjaga
 * dashboard akan memulangkan yang pertama ke onboarding.
 */
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const params = await searchParams
  const queryClient = getQueryClient()
  const user = await loadSession(queryClient)

  if (!user) {
    redirect(ROUTES.landing)
  }

  // Selama onboarding, checkout cuma pengganti layar pilih paket. Dibuka dari
  // langkah lain, ia akan melompati survei atau mengulang paket yang sudah
  // dipilih — jadi dikembalikan ke langkah yang benar.
  const onboarding = !user.onboardedAt
  if (onboarding) {
    const state = await queryClient
      .fetchQuery(onboardingQuery())
      .catch(() => null)

    if (state?.nextStep !== "plan") {
      redirect(ROUTES.onboarding)
    }
  }

  await queryClient.prefetchQuery(billingQuery())
  const { tier, period } = parseCheckoutParams(params)

  return (
    <main>
      <HydrationBoundary state={dehydrate(queryClient)}>
        <AccountLocaleProvider initialLocale={user.locale}>
          <CheckoutView
            initialTier={tier}
            initialPeriod={period}
            onboarding={onboarding}
          />
        </AccountLocaleProvider>
      </HydrationBoundary>
    </main>
  )
}
