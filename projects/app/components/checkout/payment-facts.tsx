"use client"

import * as React from "react"

import { useI18n } from "@/components/locale-provider"
import type { Payment } from "@/lib/api/types"
import { planLabel } from "@/lib/checkout"
import { formatDateTime, formatRupiah } from "@/lib/format"

/** Rincian satu tagihan, sama seperti yang tertulis di email bukti bayar. */
export function PaymentFacts({
  payment,
  timeZone,
}: {
  payment: Payment
  timeZone?: string
}) {
  const { locale, t } = useI18n()
  const rows = [
    [
      t("Paket", "Plan"),
      payment.kind === "energy"
        ? `${payment.energyUnits} energy`
        : `Satsy ${planLabel(payment.plan, locale, payment.kind)}`,
    ],
    [t("Total", "Total"), formatRupiah(payment.amountIdr, locale)],
    [
      t("Metode", "Method"),
      payment.paymentName ?? payment.method.toUpperCase(),
    ],
    payment.paidAt
      ? [t("Dibayar", "Paid"), formatDateTime(payment.paidAt, timeZone, locale)]
      : null,
    [t("No. tagihan", "Invoice"), payment.invoice],
  ].filter((row): row is string[] => row !== null)

  return (
    <dl className="grid w-full grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2 rounded-xl border border-border bg-background p-4 text-label">
      {rows.map(([label, value]) => (
        <React.Fragment key={label}>
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="text-right break-all text-foreground" data-numeric>
            {value}
          </dd>
        </React.Fragment>
      ))}
    </dl>
  )
}
