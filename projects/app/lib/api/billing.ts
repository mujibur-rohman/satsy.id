import { api } from "./client"
import type { BillingSummary } from "./types"

export const billingApi = {
  /** Paket, harga, dan pemakaian bulan ini dalam satu permintaan. */
  summary: () => api.get<BillingSummary>("/billing"),
  testPlan: (plan: "free" | "pro" | "max") =>
    api.post<{ plan: "free" | "pro" | "max" }>("/billing/test-plan", {
      plan,
    }),
}
