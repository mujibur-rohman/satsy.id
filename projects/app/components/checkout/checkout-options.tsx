"use client"

import { LandmarkIcon, QrCodeIcon, WalletIcon } from "lucide-react"

import { useI18n } from "@/components/locale-provider"
import type { BillingPeriod, BillingPlan } from "@/lib/api/types"
import {
  billingPlanOf,
  yearlySavingPercent,
  type PaidTier,
  type PaymentMethod,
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
      className="sm:grid-cols-2"
      options={(["pro", "max"] as const).map((value) => ({
        value,
        title: planName(value, locale),
        description:
          value === "pro"
            ? t(
                "WhatsApp, voice note, dan file 15 GB.",
                "WhatsApp, voice notes, and 15 GB of files."
              )
            : t(
                "Semua isi Pro tanpa batas, file 35 GB.",
                "Everything in Pro, uncapped, 35 GB of files."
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

export function PaymentMethodOptions({
  method,
  onChange,
}: {
  method: PaymentMethod
  onChange: (method: PaymentMethod) => void
}) {
  const { t } = useI18n()

  return (
    <ChoiceGroup
      legend={t("Metode pembayaran", "Payment method")}
      name="method"
      value={method}
      onChange={onChange}
      options={[
        {
          value: "qris",
          title: "QRIS",
          badge: t("Paling cepat", "Fastest"),
          description: t(
            "Scan pakai e-wallet atau m-banking apa aja.",
            "Scan with any e-wallet or mobile banking app."
          ),
          icon: <QrCodeIcon />,
        },
        {
          value: "virtual_account",
          title: "Virtual account",
          description: t(
            "Transfer dari BCA, BNI, BRI, Mandiri, dan bank lain.",
            "Transfer from BCA, BNI, BRI, Mandiri, and other banks."
          ),
          icon: <LandmarkIcon />,
        },
        {
          value: "ewallet",
          title: "E-wallet",
          description: "OVO, DANA, ShopeePay.",
          icon: <WalletIcon />,
        },
      ]}
    />
  )
}
