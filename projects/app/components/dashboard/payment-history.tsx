"use client"

import Link from "next/link"
import { ChevronRightIcon, ReceiptTextIcon } from "lucide-react"

import { PaymentStatusBadge } from "@/components/checkout/payment-status-badge"
import { useI18n } from "@/components/locale-provider"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Skeleton } from "@/components/ui/skeleton"
import { isWaiting, usePayments } from "@/hooks/use-checkout"
import { useSession } from "@/hooks/use-session"
import type { Payment } from "@/lib/api/types"
import { planLabel } from "@/lib/checkout"
import { formatDateTime, formatRupiah } from "@/lib/format"
import { paymentRoute } from "@/lib/routes"

/**
 * 50 tagihan terakhir, terbaru di atas. Yang masih menunggu bisa dibuka lagi
 * untuk dibayar; sisanya dibaca saja, dengan nomor referensi Tripay untuk
 * ditanyakan ke dukungan kalau ada yang janggal.
 */
export function PaymentHistory() {
  const { t } = useI18n()
  const { data: payments, isPending, isError } = usePayments()

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-h3">
          {t("Riwayat transaksi", "Transaction history")}
        </CardTitle>
        <CardDescription>
          {t(
            "Semua tagihan langganan dan pembelian energy dari akun ini. Bukti bayar yang lunas juga dikirim ke email.",
            "Every subscription and energy purchase bill on this account. Paid ones also have a receipt in your email."
          )}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {isPending ? (
          <div className="flex flex-col gap-3">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : isError ? (
          <p className="text-body text-destructive-text">
            {t(
              "Riwayat transaksi belum bisa diambil. Muat ulang halaman ini.",
              "Transaction history could not be loaded. Reload this page."
            )}
          </p>
        ) : payments.length === 0 ? (
          // Tanpa maskot: halaman ini padat angka (CLAUDE.md §Maskot).
          <Empty className="border border-border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ReceiptTextIcon />
              </EmptyMedia>
              <EmptyTitle>
                {t("Belum ada transaksi", "No transactions yet")}
              </EmptyTitle>
              <EmptyDescription>
                {t(
                  "Tagihan muncul di sini saat kamu membeli langganan atau energy.",
                  "Bills show up here when you purchase a subscription or energy."
                )}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {payments.map((payment) => (
              <li key={payment.id}>
                <PaymentRow payment={payment} />
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}

function PaymentRow({ payment }: { payment: Payment }) {
  const { locale, t } = useI18n()
  const { user } = useSession()
  const waiting = isWaiting(payment)
  const method = payment.paymentName ?? payment.method.toUpperCase()

  const body = (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 py-4">
      <div className="flex min-w-0 flex-1 basis-56 flex-col gap-0.5">
        <p className="text-label font-semibold text-foreground">
          {payment.kind === "energy"
            ? `${payment.energyUnits} energy`
            : `Satsy ${planLabel(payment.plan, locale, payment.kind)}`}
        </p>
        <p className="text-caption text-muted-foreground">
          {formatDateTime(
            payment.paidAt ?? payment.createdAt,
            user?.timezone,
            locale
          )}{" "}
          · {method}
        </p>
        {payment.status === "paid" && payment.reference ? (
          <p className="text-caption break-all text-faint-foreground">
            {t("Ref.", "Ref.")} {payment.reference}
          </p>
        ) : null}
      </div>
      <div className="flex items-center gap-3">
        <div className="flex flex-col items-end gap-1">
          <span className="text-label text-foreground" data-numeric>
            {formatRupiah(payment.amountIdr, locale)}
          </span>
          <PaymentStatusBadge
            status={
              waiting
                ? "pending"
                : payment.status === "pending"
                  ? "expired"
                  : payment.status
            }
          />
        </div>
        {waiting ? (
          <ChevronRightIcon
            className="size-4 text-muted-foreground"
            aria-hidden="true"
          />
        ) : null}
      </div>
    </div>
  )

  if (!waiting) return body

  return (
    <Link
      href={paymentRoute(payment.id)}
      className="-mx-2 block rounded-xl px-2 transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      aria-label={t(
        `Lanjutkan bayar ${payment.kind === "energy" ? `${payment.energyUnits} energy` : `Satsy ${planLabel(payment.plan, locale, payment.kind)}`}, ${formatRupiah(payment.amountIdr, locale)}`,
        `Continue paying for ${payment.kind === "energy" ? `${payment.energyUnits} energy` : `Satsy ${planLabel(payment.plan, locale, payment.kind)}`}, ${formatRupiah(payment.amountIdr, locale)}`
      )}
    >
      {body}
    </Link>
  )
}
