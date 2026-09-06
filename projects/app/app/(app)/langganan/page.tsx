import type { Metadata } from "next"
import { HydrationBoundary, dehydrate } from "@tanstack/react-query"

import { SubscriptionSummary } from "@/components/dashboard/subscription-summary"
import { loadSession } from "@/lib/auth/guard"
import { getQueryClient } from "@/lib/query/client"
import { billingQuery } from "@/lib/query/options"

export const metadata: Metadata = {
  title: "Langganan",
}

/**
 * F10 §5. Paket dan pemakaian bulan ini terhadap batas wajar — satu permintaan
 * ke `/billing`, yang sudah membawa keduanya.
 */
export default async function Page() {
  const queryClient = getQueryClient()

  await loadSession(queryClient)
  await queryClient.prefetchQuery(billingQuery())

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <header className="flex flex-col gap-2">
        <h1 className="text-h1 text-foreground">Langganan</h1>
        <p className="max-w-[60ch] text-body text-pretty text-muted-foreground">
          Paket kamu sekarang, dan seberapa jauh pemakaian bulan ini dari batas
          wajarnya.
        </p>
      </header>

      <SubscriptionSummary />
    </HydrationBoundary>
  )
}
