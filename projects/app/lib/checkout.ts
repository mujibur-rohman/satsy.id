/**
 * Isi halaman checkout yang bukan tampilan: paket apa yang dibeli, untuk
 * berapa lama, dan dibayar lewat apa. Harganya sendiri tidak ditulis di sini —
 * selalu diambil dari `/billing`, supaya yang ditagih sama dengan yang tertulis.
 */

import type {
  BillingPeriod,
  BillingPlan,
  PaymentChannel,
  PaymentGroup,
} from "@/lib/api/types"
import type { SupportedLocale } from "@/lib/i18n"
import { translate } from "@/lib/i18n"
import { planName } from "@/lib/plans"

export type PaidTier = "small" | "pro" | "max"

/** Urutan tampil. QRIS paling depan: paling murah dan paling cepat (F11 §3). */
export const PAYMENT_GROUPS: PaymentGroup[] = [
  "qris",
  "virtual_account",
  "ewallet",
  "retail",
]

/** Channel yang bisa menerima nominal ini, dikelompokkan dan diurutkan. */
export function channelsByGroup(
  channels: PaymentChannel[],
  amount: number
): Map<PaymentGroup, PaymentChannel[]> {
  const groups = new Map<PaymentGroup, PaymentChannel[]>()

  for (const group of PAYMENT_GROUPS) {
    const usable = channels.filter(
      (channel) =>
        channel.group === group &&
        (!channel.minAmount || amount >= channel.minAmount) &&
        (!channel.maxAmount || amount <= channel.maxAmount)
    )
    if (usable.length > 0) groups.set(group, usable)
  }

  return groups
}

export function tierOfPlan(plan: BillingPlan): PaidTier {
  return plan.startsWith("small_")
    ? "small"
    : plan.startsWith("max_")
      ? "max"
      : "pro"
}

export function periodOfPlan(plan: BillingPlan): BillingPeriod {
  return plan.endsWith("_yearly") ? "yearly" : "monthly"
}

export function billingPlanOf(
  tier: PaidTier,
  period: BillingPeriod
): BillingPlan {
  return `${tier}_${period}`
}

/** Param URL tidak dipercaya: yang tidak dikenali jatuh ke Pro bulanan. */
export function parseCheckoutParams(
  params: Record<string, string | string[] | undefined>
): { tier: PaidTier; period: BillingPeriod } {
  return {
    tier:
      params.plan === "small" ? "small" : params.plan === "max" ? "max" : "pro",
    period: params.period === "yearly" ? "yearly" : "monthly",
  }
}

/** Potongan tahunan terhadap dua belas kali harga bulanan, dibulatkan. */
export function yearlySavingPercent(
  prices: Record<BillingPlan, number>,
  tier: PaidTier
): number {
  const monthly = prices[billingPlanOf(tier, "monthly")] * 12
  const yearly = prices[billingPlanOf(tier, "yearly")]

  return Math.round((1 - yearly / monthly) * 100)
}

/**
 * Paket berbayar yang sedang berjalan, dengan aturan yang sama seperti server:
 * paket yang sudah lewat masanya dihitung tidak ada.
 */
export function activeTierOf(
  user: { plan: string; planExpiresAt: string | null } | null,
  now = Date.now()
): PaidTier | null {
  if (!user?.planExpiresAt || new Date(user.planExpiresAt).getTime() <= now) {
    return null
  }
  if (user.plan === "max") return "max"
  if (user.plan === "pro") return "pro"
  if (user.plan === "small") return "small"
  return null
}

/** "Pro · Bulanan" — cara satu tagihan menyebut isinya. */
export function planLabel(
  plan: BillingPlan,
  locale: SupportedLocale,
  kind: "purchase" | "upgrade" = "purchase"
): string {
  const name = planName(tierOfPlan(plan), locale)
  if (kind === "upgrade") {
    return translate(locale, `Upgrade ke ${name}`, `Upgrade to ${name}`)
  }
  const period =
    periodOfPlan(plan) === "yearly"
      ? translate(locale, "Tahunan", "Yearly")
      : translate(locale, "Bulanan", "Monthly")

  return `${name} · ${period}`
}
