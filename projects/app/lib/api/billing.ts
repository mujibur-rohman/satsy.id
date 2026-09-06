import { api } from "./client"
import type { BillingSummary } from "./types"

export const billingApi = {
  /** Paket, harga, dan pemakaian bulan ini dalam satu permintaan. */
  summary: () => api.get<BillingSummary>("/billing"),
}
