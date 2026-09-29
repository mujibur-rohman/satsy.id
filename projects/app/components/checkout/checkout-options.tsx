"use client"

import { useI18n } from "@/components/locale-provider"
import type { BillingPeriod, BillingPlan } from "@/lib/api/types"
import {
  billingPlanOf,
  yearlySavingPercent,
  type PaidTier,
} from "@/lib/checkout"
import { formatRupiah } from "@/lib/format"
import { planName } from "@/lib/plans"
import { ChoiceGroup } from "./choice-group"

type Prices = Record<BillingPlan, number>

export function PlanOptions({
  tier,
  prices,
  onChange,
}: {
  tier: PaidTier
  prices: Prices
  onChange: (tier: PaidTier) => void
}) {
  const { locale, t } = useI18n()

  return (
    <ChoiceGroup
      legend={t("Paket", "Plan")}
      name="plan"
      value={tier}
      onChange={onChange}
      className="sm:grid-cols-3"
      options={(["small", "pro", "max"] as const).map((value) => ({
        value,
        title: planName(value, locale),
        description:
          value === "small"
            ? t(
                "100 energy sebulan, WhatsApp, dan file 5 GB.",
                "100 energy a month, WhatsApp, and 5 GB of files."
              )
            : value === "pro"
              ? t(
                  "300 energy sebulan, WhatsApp, dan file 15 GB.",
                  "300 energy a month, WhatsApp, and 15 GB of files."
                )
              : t(
                  "1.000 energy sebulan, file 35 GB, dan grup (segera).",
                  "1,000 energy a month, 35 GB of files, and groups (soon)."
                ),
        aside: (
          <span
            className="text-label font-semibold text-foreground"
            data-numeric
          >
            {formatRupiah(prices[billingPlanOf(value, "monthly")], locale)}
            <span className="block text-caption font-normal text-muted-foreground">
              {t("/bulan", "/month")}
            </span>
          </span>
        ),
      }))}
    />
  )
}

export function PeriodOptions({
  tier,
  period,
  prices,
  onChange,
}: {
  tier: PaidTier
  period: BillingPeriod
  prices: Prices
  onChange: (period: BillingPeriod) => void
}) {
  const { locale, t } = useI18n()
  const monthly = formatRupiah(prices[billingPlanOf(tier, "monthly")], locale)
  const yearly = formatRupiah(prices[billingPlanOf(tier, "yearly")], locale)
  const saving = yearlySavingPercent(prices, tier)

  return (
    <ChoiceGroup
      legend={t("Periode", "Billing period")}
      name="period"
      value={period}
      onChange={onChange}
      className="sm:grid-cols-2"
      options={[
        {
          value: "monthly",
          title: t("Bulanan", "Monthly"),
          description: t(`${monthly} per bulan`, `${monthly} a month`),
        },
        {
          value: "yearly",
          title: t("Tahunan", "Yearly"),
          badge: t(`Hemat ${saving}%`, `Save ${saving}%`),
          description: t(`${yearly} per tahun`, `${yearly} a year`),
        },
      ]}
    />
  )
}
