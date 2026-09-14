"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"

import { useI18n } from "@/components/locale-provider"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { useCheckout } from "@/hooks/use-checkout"
import { useSession } from "@/hooks/use-session"
import type { Payment } from "@/lib/api/types"
import { periodOfPlan, tierOfPlan } from "@/lib/checkout"
import { ROUTES, checkoutRoute, paymentRoute } from "@/lib/routes"
import { PaymentFacts } from "./payment-facts"
import { PaymentStatusBadge } from "./payment-status-badge"

/** Kedaluwarsa, gagal, atau dikembalikan: tagihan ini sudah tidak bisa dibayar. */
export function PaymentClosed({ payment }: { payment: Payment }) {
  const { t } = useI18n()
  const router = useRouter()
  const { user } = useSession()
  const checkout = useCheckout()
  const tier = tierOfPlan(payment.plan)
  const period = periodOfPlan(payment.plan)

  // F11 §5: kode baru dengan satu ketukan, paket dan metodenya sama.
  function retry() {
    checkout.mutate(
      {
        plan: payment.plan,
        method: payment.method.toUpperCase(),
        requestKey: crypto.randomUUID(),
      },
      { onSuccess: (next) => router.replace(paymentRoute(next.id)) }
    )
  }

  const copy = {
    expired: {
      title: t("Kode bayarnya sudah kedaluwarsa", "This payment code expired"),
      body: t(
        "Tidak ada uang yang ditarik. Buat kode baru untuk lanjut berlangganan.",
        "No money was taken. Make a new code to keep subscribing."
      ),
    },
    failed: {
      title: t("Pembayarannya gagal", "The payment failed"),
      body: t(
        "Paketnya belum diaktifkan. Coba lagi, atau pakai metode bayar lain.",
        "Your plan wasn't activated. Try again, or use another payment method."
      ),
    },
    refunded: {
      title: t(
        "Pembayaran ini sudah dikembalikan",
        "This payment was refunded"
      ),
      body: t(
        "Dananya dikembalikan ke rekening atau e-wallet asalnya.",
        "The money went back to the account or e-wallet it came from."
      ),
    },
  }[
    payment.status === "refunded"
      ? "refunded"
      : payment.status === "failed"
        ? "failed"
        : "expired"
  ]

  return (
    <div className="flex flex-col items-start gap-6">
      <div className="flex flex-col gap-2">
        <PaymentStatusBadge
          status={payment.status === "pending" ? "expired" : payment.status}
        />
        <h1 className="text-h1 text-balance text-foreground">{copy.title}</h1>
        <p className="max-w-[52ch] text-body text-pretty text-muted-foreground">
          {copy.body}
        </p>
      </div>

      <PaymentFacts payment={payment} timeZone={user?.timezone} />

      {payment.status === "refunded" ? (
        <Button
          variant="outline"
          className="min-h-12"
          nativeButton={false}
          render={<Link href={ROUTES.subscription} />}
        >
          {t("Lihat langganan", "View subscription")}
        </Button>
      ) : (
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button
            className="min-h-12"
            onClick={retry}
            disabled={checkout.isPending || checkout.isSuccess}
          >
            {checkout.isPending || checkout.isSuccess ? (
              <Spinner data-icon="inline-start" />
            ) : null}
            {t("Buat kode bayar baru", "Make a new payment code")}
          </Button>
          <Button
            variant="outline"
            className="min-h-12"
            nativeButton={false}
            render={<Link href={checkoutRoute(tier, period)} />}
          >
            {t("Ganti metode bayar", "Change payment method")}
          </Button>
        </div>
      )}
    </div>
  )
}
