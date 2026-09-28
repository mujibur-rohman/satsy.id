import { HydrationBoundary, dehydrate } from "@tanstack/react-query"

import { PaymentHistory } from "@/components/dashboard/payment-history"
import { Localized } from "@/components/localized"
import { loadSession } from "@/lib/auth/guard"
import { localizedAccountMetadata } from "@/lib/metadata"
import { getQueryClient } from "@/lib/query/client"
import { paymentsQuery } from "@/lib/query/options"

export const generateMetadata = () =>
  localizedAccountMetadata("Riwayat", "History")

export default async function Page() {
  const queryClient = getQueryClient()

  await loadSession(queryClient)
  await queryClient.prefetchQuery(paymentsQuery())

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <header className="flex flex-col gap-2">
        <h1 className="text-h1 text-foreground">
          <Localized id="Riwayat" en="History" />
        </h1>
        <p className="max-w-[60ch] text-body text-pretty text-muted-foreground">
          <Localized
            id="Lihat transaksi langganan dan pembelian energy akunmu."
            en="View your subscription and energy purchase history."
          />
        </p>
      </header>

      <PaymentHistory />
    </HydrationBoundary>
  )
}
