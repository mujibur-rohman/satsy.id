import { HydrationBoundary, dehydrate } from "@tanstack/react-query"

import { PaymentHistory } from "@/components/dashboard/payment-history"
import { SubscriptionSummary } from "@/components/dashboard/subscription-summary"
import { Localized } from "@/components/localized"
import { loadSession } from "@/lib/auth/guard"
import { getQueryClient } from "@/lib/query/client"
import { billingQuery, paymentsQuery } from "@/lib/query/options"
import { localizedAccountMetadata } from "@/lib/metadata"

export const generateMetadata = () =>
  localizedAccountMetadata("Langganan", "Subscription")

/**
 * F10 §5. Paket dan pemakaian bulan ini terhadap batas wajar — satu permintaan
 * ke `/billing`, yang sudah membawa keduanya — lalu riwayat transaksinya.
 */
export default async function Page() {
  const queryClient = getQueryClient()

  await loadSession(queryClient)
  await Promise.all([
    queryClient.prefetchQuery(billingQuery()),
    queryClient.prefetchQuery(paymentsQuery()),
  ])

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <header className="flex flex-col gap-2">
        <h1 className="text-h1 text-foreground">
          <Localized id="Langganan" en="Subscription" />
        </h1>
        <p className="max-w-[60ch] text-body text-pretty text-muted-foreground">
          <Localized
            id="Paket kamu sekarang, dan seberapa jauh pemakaian bulan ini dari batas wajarnya."
            en="Your current plan and how this month's usage compares with its limits."
          />
        </p>
      </header>

      <SubscriptionSummary />
      <PaymentHistory />
    </HydrationBoundary>
  )
}
