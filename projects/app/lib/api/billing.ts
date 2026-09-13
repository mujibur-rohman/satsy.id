import { api } from "./client"
import type { BillingPeriod, BillingSummary } from "./types"

export const billingApi = {
  /** Paket, harga, dan pemakaian bulan ini dalam satu permintaan. */
  summary: () => api.get<BillingSummary>("/billing"),
  /** Jalur uji: hanya jalan selama payment gateway belum disetel di server. */
  testPlan: (plan: "free" | "pro" | "max", period?: BillingPeriod) =>
    api.post<{ plan: "free" | "pro" | "max" }>("/billing/test-plan", {
      plan,
      period,
    }),
}
