"use client"

import * as React from "react"
import Link from "@/components/app-link"
import { ArrowLeftIcon } from "lucide-react"

import { useI18n } from "@/components/locale-provider"
import { PublicLanguageSwitcher } from "@/components/public-language-switcher"
import { Skeleton } from "@/components/mantine/primitives"
import { isWaiting, usePayment } from "@/hooks/use-checkout"
import { useSession } from "@/hooks/use-session"
import { ROUTES } from "@/lib/routes"
import { PaymentClosed } from "./payment-closed"
import { PaymentPaid } from "./payment-paid"
import { PaymentPending } from "./payment-pending"

/**
 * Halaman satu tagihan. Dibuka setelah checkout, dari riwayat transaksi, dan
 * oleh Tripay saat pembeli kembali dari halaman bayarnya.
 */
export function PaymentView({
  paymentId,
  onboarding,
}: {
  paymentId: string
  /** Dibeli dari layar pilih paket, sebelum onboarding selesai. */
  onboarding: boolean
}) {
  const { t } = useI18n()
  const { user } = useSession()
  const { data: payment, isPending, isError } = usePayment(paymentId)
  const [, rerender] = React.useReducer((count: number) => count + 1, 0)

  // Polling tidak memicu render kalau datanya sama, jadi tenggatnya dijaga
  // sendiri: tepat saat habis, layar pindah ke "kedaluwarsa".
  const deadline = payment?.status === "pending" ? payment.expiresAt : null
  React.useEffect(() => {
    if (!deadline) return
    const left = new Date(deadline).getTime() - Date.now()
    if (left <= 0) return
    const timer = window.setTimeout(rerender, left + 250)
    return () => window.clearTimeout(timer)
  }, [deadline])

  return (
    <div className="mx-auto flex min-h-svh w-full max-w-xl flex-col gap-6 px-4 py-4 sm:gap-8 sm:px-8 sm:py-8">
      <div className="flex items-center justify-between gap-4">
        <Link
          href={onboarding ? ROUTES.onboarding : ROUTES.subscription}
          className="-ml-2 inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-label text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <ArrowLeftIcon className="size-4" aria-hidden="true" />
          {onboarding
            ? t("Kembali ke pilihan paket", "Back to plans")
            : t("Kembali ke Langganan", "Back to Subscription")}
        </Link>
        <PublicLanguageSwitcher />
      </div>

      <div className="rounded-3xl border border-border bg-card p-6 shadow-xs sm:p-8">
        {isPending ? (
          <Skeleton className="h-[480px] w-full rounded-xl" />
        ) : isError ? (
          <p className="text-body text-destructive-text">
            {t(
              "Tagihan ini belum bisa dibuka. Muat ulang halaman ini.",
              "This bill could not be loaded. Reload this page."
            )}
          </p>
        ) : payment.status === "paid" ? (
          <PaymentPaid payment={payment} onboarding={onboarding} />
        ) : isWaiting(payment) ? (
          <PaymentPending payment={payment} timeZone={user?.timezone} />
        ) : (
          <PaymentClosed payment={payment} />
        )}
      </div>
    </div>
  )
}
