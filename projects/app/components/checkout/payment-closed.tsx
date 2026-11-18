"use client"

import Link from "@/components/app-link"
import { useRouter } from "@/hooks/use-app-router"
import { toast } from "@/components/mantine/notifications"

import { useI18n } from "@/components/locale-provider"
import { Button, buttonVariants } from "@/components/mantine/primitives"
import { useCheckout } from "@/hooks/use-checkout"
import { billingApi } from "@/lib/api/billing"
import { messageForUser } from "@/lib/api/error"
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
    if (payment.kind === "energy") {
      void billingApi
        .checkoutEnergy(
          payment.energyUnits ?? 100,
          payment.method.toUpperCase(),
          crypto.randomUUID()
        )
        .then((next) => router.replace(paymentRoute(next.id)))
        .catch((error) => toast.error(messageForUser(error)))
      return
    }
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
        payment.kind === "energy"
          ? "Tidak ada uang yang ditarik. Buat kode baru untuk membeli energy."
          : "Tidak ada uang yang ditarik. Buat kode baru untuk lanjut berlangganan.",
        payment.kind === "energy"
          ? "No money was taken. Make a new code to buy energy."
          : "No money was taken. Make a new code to keep subscribing."
      ),
    },
    failed: {
      title: t("Pembayarannya gagal", "The payment failed"),
      body: t(
        payment.kind === "energy"
          ? "Energy belum ditambahkan. Coba lagi atau pilih metode bayar lain."
          : "Paketnya belum diaktifkan. Coba lagi, atau pakai metode bayar lain.",
        payment.kind === "energy"
          ? "Energy was not added. Try again or choose another payment method."
          : "Your plan wasn't activated. Try again, or use another payment method."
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
        <Link
          href={ROUTES.subscription}
          className={buttonVariants({
            variant: "outlined",
            className: "min-h-12",
          })}
        >
          {t("Lihat langganan", "View subscription")}
        </Link>
      ) : (
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button
            className="min-h-12"
            onClick={retry}
            loading={checkout.isPending || checkout.isSuccess}
            disabled={checkout.isPending || checkout.isSuccess}
          >
            {t("Buat kode bayar baru", "Make a new payment code")}
          </Button>
          <Link
            href={
              payment.kind === "energy"
                ? ROUTES.settingsEnergy
                : checkoutRoute(tier, period)
            }
            className={buttonVariants({
              variant: "outlined",
              className: "min-h-12",
            })}
          >
            {t("Ganti metode bayar", "Change payment method")}
          </Link>
        </div>
      )}
    </div>
  )
}
