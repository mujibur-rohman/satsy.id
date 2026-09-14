import { notFound, redirect } from "next/navigation"
import { HydrationBoundary, dehydrate } from "@tanstack/react-query"

import { AccountLocaleProvider } from "@/components/account-locale-provider"
import { PaymentView } from "@/components/checkout/payment-view"
import { ApiError } from "@/lib/api/error"
import { loadSession } from "@/lib/auth/guard"
import { localizedAccountMetadata } from "@/lib/metadata"
import { getQueryClient } from "@/lib/query/client"
import { paymentQuery } from "@/lib/query/options"
import { ROUTES } from "@/lib/routes"

export const generateMetadata = () =>
  localizedAccountMetadata("Pembayaran", "Payment")

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Satu tagihan. Di luar grup `(app)` karena alasan yang sama dengan
 * `/checkout`: tagihan juga dibayar dari tengah onboarding. Tripay memulangkan
 * pembeli ke sini setelah membayar di halamannya.
 */
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  if (!UUID.test(id)) notFound()

  const queryClient = getQueryClient()
  const user = await loadSession(queryClient)

  if (!user) {
    redirect(ROUTES.landing)
  }

  try {
    await queryClient.fetchQuery(paymentQuery(id))
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound()
    throw error
  }

  return (
    <main>
      <HydrationBoundary state={dehydrate(queryClient)}>
        <AccountLocaleProvider initialLocale={user.locale}>
          <PaymentView paymentId={id} onboarding={!user.onboardedAt} />
        </AccountLocaleProvider>
      </HydrationBoundary>
    </main>
  )
}
