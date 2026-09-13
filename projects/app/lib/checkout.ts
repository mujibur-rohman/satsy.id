/**
 * Isi halaman checkout yang bukan tampilan: paket apa yang dibeli, untuk
 * berapa lama, dan dibayar lewat apa. Harganya sendiri tidak ditulis di sini —
 * selalu diambil dari `/billing`, supaya yang ditagih sama dengan yang tertulis.
 */

import type { BillingPeriod, BillingPlan } from "@/lib/api/types"

export type PaidTier = "pro" | "max"

export const PAYMENT_METHODS = ["qris", "virtual_account", "ewallet"] as const
export type PaymentMethod = (typeof PAYMENT_METHODS)[number]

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
    tier: params.plan === "max" ? "max" : "pro",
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
