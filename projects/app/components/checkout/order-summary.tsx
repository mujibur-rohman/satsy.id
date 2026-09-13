"use client"

import { FlaskConicalIcon } from "lucide-react"

import { useI18n } from "@/components/locale-provider"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import type { BillingPeriod, BillingPlan } from "@/lib/api/types"
import { billingPlanOf, type PaidTier } from "@/lib/checkout"
import { formatRupiah } from "@/lib/format"
import { planName } from "@/lib/plans"
import { PromoCode } from "./promo-code"

export function OrderSummary({
  tier,
  period,
  prices,
  configured,
  pending,
  onPay,
}: {
  tier: PaidTier
  period: BillingPeriod
  prices: Record<BillingPlan, number>
  /** Payment gateway sudah disetel di server. */
  configured: boolean
  pending: boolean
  onPay: () => void
}) {
  const { locale, t } = useI18n()
  const name = planName(tier, locale)
  const total = prices[billingPlanOf(tier, period)]
  const periodLabel =
    period === "yearly" ? t("Tahunan", "Yearly") : t("Bulanan", "Monthly")

  return (
    <section
      aria-labelledby="order-summary-title"
      className="flex flex-col gap-5 rounded-3xl border border-border bg-card p-6 shadow-xs sm:p-8 lg:sticky lg:top-8"
    >
      <h2 id="order-summary-title" className="text-h3 text-foreground">
        {t("Ringkasan", "Summary")}
      </h2>

      <div className="flex items-start justify-between gap-4 text-label">
        <div className="flex flex-col gap-0.5">
          <p className="font-semibold text-foreground">Satsy {name}</p>
          <p className="text-caption text-muted-foreground">{periodLabel}</p>
        </div>
        <p className="text-foreground" data-numeric>
          {formatRupiah(total, locale)}
        </p>
      </div>

      <PromoCode />

      <div className="flex flex-col gap-1 border-t border-border pt-5">
        <div className="flex items-baseline justify-between gap-4">
          <span className="text-label text-muted-foreground">
            {t("Total", "Total")}
          </span>
          <span
            className="text-[32px] leading-none font-bold tracking-tight text-foreground"
            data-numeric
          >
            {formatRupiah(total, locale)}
          </span>
        </div>
        <p className="text-caption text-muted-foreground">
          {period === "yearly"
            ? t(
                "Berlaku 1 tahun. Tidak diperpanjang otomatis.",
                "Valid for 1 year. It won't renew automatically."
              )
            : t(
                "Berlaku 1 bulan. Tidak diperpanjang otomatis.",
                "Valid for 1 month. It won't renew automatically."
              )}
        </p>
      </div>

      {configured ? (
        <div className="flex flex-col gap-2">
          <Button className="min-h-12 w-full" disabled>
            {t(
              `Bayar ${formatRupiah(total)}`,
              `Pay ${formatRupiah(total, locale)}`
            )}
          </Button>
          <p className="text-caption text-muted-foreground">
            {t(
              "Pembayaran lewat web sedang disiapkan.",
              "Paying on the web is on its way."
            )}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <Alert>
            <FlaskConicalIcon />
            <AlertTitle>{t("Mode uji", "Test mode")}</AlertTitle>
            <AlertDescription>
              {t(
                "Pembayaran belum aktif, jadi paketnya langsung aktif tanpa ditagih.",
                "Payments aren't live yet, so the plan turns on without a charge."
              )}
            </AlertDescription>
          </Alert>
          <Button
            className="min-h-12 w-full"
            onClick={onPay}
            disabled={pending}
          >
            {pending ? <Spinner data-icon="inline-start" /> : null}
            {t(`Aktifkan ${name}`, `Activate ${name}`)}
          </Button>
        </div>
      )}
    </section>
  )
}
