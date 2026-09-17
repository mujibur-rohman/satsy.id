"use client"

import { FlaskConicalIcon, InfoIcon } from "lucide-react"

import { useI18n } from "@/components/locale-provider"
import {
  CompoundAlert,
  CompoundAlertDescription,
  CompoundAlertTitle,
} from "@/components/ui/compound-alert"
import { Button } from "@/components/ui/button"
import type {
  BillingPeriod,
  BillingPlan,
  PaymentChannel,
  UpgradeQuote,
} from "@/lib/api/types"
import { billingPlanOf, type PaidTier } from "@/lib/checkout"
import { formatDate, formatRupiah } from "@/lib/format"
import { planName } from "@/lib/plans"
import { PromoCode } from "./promo-code"

export function OrderSummary({
  tier,
  period,
  prices,
  upgrade,
  configured,
  channel,
  activeTier,
  activeUntil,
  timeZone,
  pending,
  onPay,
}: {
  tier: PaidTier
  period: BillingPeriod
  prices: Record<BillingPlan, number>
  /** Ada kalau pilihan ini menaikkan Pro yang berjalan ke Max. */
  upgrade: UpgradeQuote | null
  /** Payment gateway sudah disetel di server. */
  configured: boolean
  /** Channel terpilih; null selama daftar belum ada. */
  channel: PaymentChannel | null
  /** Paket berbayar yang sedang berjalan, kalau ada. */
  activeTier: PaidTier | null
  activeUntil: string | null
  timeZone?: string
  pending: boolean
  onPay: () => void
}) {
  const { locale, t } = useI18n()
  const name = planName(tier, locale)
  const listPrice = prices[billingPlanOf(tier, period)]
  const total = upgrade?.amountIdr ?? listPrice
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
          <p className="font-semibold text-foreground">
            {upgrade
              ? t(`Upgrade ke ${name}`, `Upgrade to ${name}`)
              : `Satsy ${name}`}
          </p>
          <p className="text-caption text-muted-foreground">
            {upgrade ? t("Sisa periode", "Rest of period") : periodLabel}
          </p>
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
          {upgrade
            ? t(
                `Selisih Pro ke Max untuk sisa harinya. Perpanjangan berikutnya ${formatRupiah(listPrice)}.`,
                `The Pro-to-Max difference for the days left. Renewing after that costs ${formatRupiah(listPrice, locale)}.`
              )
            : period === "yearly"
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

      <PeriodNote
        tier={tier}
        upgrade={upgrade}
        activeTier={activeTier}
        activeUntil={activeUntil}
        timeZone={timeZone}
      />

      {configured ? (
        <div className="flex flex-col gap-2">
          <Button
            className="min-h-12 w-full"
            onClick={onPay}
            loading={pending}
            disabled={pending || !channel}
          >
            {t(
              `Bayar ${formatRupiah(total)}`,
              `Pay ${formatRupiah(total, locale)}`
            )}
          </Button>
          {channel ? (
            <p className="text-caption text-muted-foreground">
              {t(
                `Lewat ${channel.name}. Kode bayarnya muncul di halaman berikutnya.`,
                `With ${channel.name}. Your payment code shows on the next page.`
              )}
            </p>
          ) : null}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <CompoundAlert>
            <FlaskConicalIcon />
            <div>
              <CompoundAlertTitle>{t("Mode uji", "Test mode")}</CompoundAlertTitle>
              <CompoundAlertDescription>
                {t(
                  "Pembayaran belum aktif, jadi paketnya langsung aktif tanpa ditagih.",
                  "Payments aren't live yet, so the plan turns on without a charge."
                )}
              </CompoundAlertDescription>
            </div>
          </CompoundAlert>
          <Button
            className="min-h-12 w-full"
            onClick={onPay}
            loading={pending}
            disabled={pending}
          >
            {t(`Aktifkan ${name}`, `Activate ${name}`)}
          </Button>
        </div>
      )}
    </section>
  )
}

/**
 * F11 §8: yang terjadi pada paket yang sedang berjalan dinyatakan sebelum
 * membayar, bukan sesudahnya. Perpanjangan disambung; upgrade Pro ke Max
 * mempertahankan tanggal berakhirnya; pindah paket lainnya dimulai saat
 * pembayaran masuk dan sisa hari paket lama tidak dikembalikan.
 */
function PeriodNote({
  tier,
  upgrade,
  activeTier,
  activeUntil,
  timeZone,
}: {
  tier: PaidTier
  upgrade: UpgradeQuote | null
  activeTier: PaidTier | null
  activeUntil: string | null
  timeZone?: string
}) {
  const { locale, t } = useI18n()

  if (upgrade) {
    const until = formatDate(upgrade.activeUntil, timeZone, locale)
    return (
      <p className="flex gap-2 rounded-xl bg-muted p-3 text-caption text-muted-foreground">
        <InfoIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span>
          {t(
            `Max langsung aktif begitu pembayaran masuk. Masa aktifnya tetap sampai ${until}, sama seperti Pro kamu sekarang.`,
            `Max turns on as soon as this payment lands. It stays valid until ${until}, the same date as your current Pro.`
          )}
        </span>
      </p>
    )
  }

  if (!activeTier || !activeUntil) return null

  const until = formatDate(activeUntil, timeZone, locale)
  const current = planName(activeTier, locale)

  return (
    <p className="flex gap-2 rounded-xl bg-muted p-3 text-caption text-muted-foreground">
      <InfoIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>
        {activeTier === tier
          ? t(
              `Periode barunya disambung setelah ${current} kamu yang sekarang habis, ${until}.`,
              `The new period starts when your current ${current} ends, ${until}.`
            )
          : t(
              `${current} kamu yang berlaku sampai ${until} berhenti begitu pembayaran ini masuk. Sisa harinya tidak dikembalikan.`,
              `Your ${current}, valid until ${until}, ends as soon as this payment lands. Unused days aren't refunded.`
            )}
      </span>
    </p>
  )
}
