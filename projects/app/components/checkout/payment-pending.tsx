"use client"

import Link from "@/components/app-link"
import { RefreshCwIcon } from "lucide-react"
import { toast } from "@/components/mantine/notifications"

import { useI18n } from "@/components/locale-provider"
import { Button, buttonVariants } from "@/components/mantine/primitives"
import { useCheckPayment } from "@/hooks/use-checkout"
import type { Payment } from "@/lib/api/types"
import { periodOfPlan, planLabel, tierOfPlan } from "@/lib/checkout"
import { formatRupiah } from "@/lib/format"
import { ROUTES, checkoutRoute } from "@/lib/routes"
import { PayTarget } from "./pay-target"
import { PaymentCountdown } from "./payment-countdown"
import { PaymentInstructions } from "./payment-instructions"
import { PaymentStatusBadge } from "./payment-status-badge"

export function PaymentPending({
  payment,
  timeZone,
}: {
  payment: Payment
  timeZone?: string
}) {
  const { locale, t } = useI18n()
  const check = useCheckPayment(payment.id)
  const amount = formatRupiah(payment.amountIdr, locale)
  const method = payment.paymentName ?? payment.method.toUpperCase()

  function checkNow() {
    check.mutate(undefined, {
      onSuccess: (result) => {
        if (result.status === "pending") {
          toast.info(
            t(
              "Pembayarannya belum masuk. Kalau baru bayar, tunggu sebentar lalu cek lagi.",
              "The payment hasn't arrived yet. If you just paid, wait a moment and check again."
            )
          )
        }
      },
    })
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <PaymentStatusBadge status="pending" />
        <p
          className="text-[40px] leading-none font-bold tracking-tight text-foreground"
          data-numeric
        >
          {amount}
        </p>
        <p className="text-body text-muted-foreground">
          {payment.kind === "energy"
            ? `${payment.energyUnits} energy`
            : `Satsy ${planLabel(payment.plan, locale, payment.kind)}`}{" "}
          · {method}
        </p>
        <PaymentCountdown expiresAt={payment.expiresAt} timeZone={timeZone} />
      </div>

      <PayTarget payment={payment} amount={amount} method={method} />

      {payment.instructions.length > 0 ? (
        <PaymentInstructions instructions={payment.instructions} />
      ) : null}

      <div className="flex flex-col gap-3 border-t border-border pt-6 sm:flex-row sm:items-center">
        <Button
          variant="outlined"
          className="min-h-11"
          onClick={checkNow}
          loading={check.isPending}
          leftIcon={<RefreshCwIcon className="size-4" />}
        >
          {t("Aku sudah bayar, cek status", "I've paid, check status")}
        </Button>
        <Link
          href={
            payment.kind === "energy"
              ? ROUTES.settingsEnergy
              : checkoutRoute(
                  tierOfPlan(payment.plan),
                  periodOfPlan(payment.plan)
                )
          }
          className={buttonVariants({ variant: "text", className: "min-h-11" })}
        >
          {t("Ganti metode bayar", "Change payment method")}
        </Link>
      </div>
      <p className="text-caption text-muted-foreground" aria-live="polite">
        {t(
          "Halaman ini berubah sendiri begitu pembayaranmu masuk.",
          "This page updates by itself once your payment arrives."
        )}
      </p>
    </div>
  )
}
