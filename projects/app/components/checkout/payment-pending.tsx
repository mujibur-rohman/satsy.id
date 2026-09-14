"use client"

import Link from "next/link"
import { RefreshCwIcon } from "lucide-react"
import { toast } from "sonner"

import { useI18n } from "@/components/locale-provider"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { useCheckPayment } from "@/hooks/use-checkout"
import type { Payment } from "@/lib/api/types"
import { periodOfPlan, planLabel, tierOfPlan } from "@/lib/checkout"
import { formatRupiah } from "@/lib/format"
import { checkoutRoute } from "@/lib/routes"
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
          Satsy {planLabel(payment.plan, locale, payment.kind)} · {method}
        </p>
        <PaymentCountdown expiresAt={payment.expiresAt} timeZone={timeZone} />
      </div>

      <PayTarget payment={payment} amount={amount} method={method} />

      {payment.instructions.length > 0 ? (
        <PaymentInstructions instructions={payment.instructions} />
      ) : null}

      <div className="flex flex-col gap-3 border-t border-border pt-6 sm:flex-row sm:items-center">
        <Button
          variant="outline"
          className="min-h-11"
          onClick={checkNow}
          disabled={check.isPending}
        >
          {check.isPending ? (
            <Spinner data-icon="inline-start" />
          ) : (
            <RefreshCwIcon data-icon="inline-start" />
          )}
          {t("Aku sudah bayar, cek status", "I've paid, check status")}
        </Button>
        <Button
          variant="ghost"
          className="min-h-11"
          nativeButton={false}
          render={
            <Link
              href={checkoutRoute(
                tierOfPlan(payment.plan),
                periodOfPlan(payment.plan)
              )}
            />
          }
        >
          {t("Ganti metode bayar", "Change payment method")}
        </Button>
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
