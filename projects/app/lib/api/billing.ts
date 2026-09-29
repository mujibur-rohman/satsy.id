import { api } from "./client"
import type {
  BillingPeriod,
  BillingPlan,
  BillingSummary,
  Payment,
  PaymentChannel,
} from "./types"

interface PlanCancellation {
  planExpiresAt: string
  planCanceledAt: string | null
}

export const billingApi = {
  /** Paket, harga, dan pemakaian bulan ini dalam satu permintaan. */
  summary: () => api.get<BillingSummary>("/billing"),
  /** Channel yang aktif di Tripay. Kosong selama pembayaran belum disetel. */
  channels: () => api.get<PaymentChannel[]>("/billing/channels"),
  /**
   * `requestKey` membuat klik ganda jadi satu tagihan. Server juga
   * mengembalikan kode yang masih terbuka untuk paket dan metode yang sama.
   */
  checkout: (plan: BillingPlan, method: string, requestKey: string) =>
    api.post<Payment>("/billing/checkout", { plan, method, requestKey }),
  checkoutEnergy: (units: number, method: string, requestKey: string) =>
    api.post<Payment>("/billing/energy/checkout", { units, method, requestKey }),
  /** Tanpa refund: paket tetap jalan sampai tanggal berakhirnya. */
  cancel: () => api.post<PlanCancellation>("/billing/cancel"),
  resume: () => api.post<PlanCancellation>("/billing/resume"),
  payments: () => api.get<Payment[]>("/billing/payments"),
  payment: (id: string) => api.get<Payment>(`/billing/payments/${id}`),
  /** Menanyakan langsung ke Tripay, untuk saat webhook belum sampai. */
  checkPayment: (id: string) =>
    api.post<Payment>(`/billing/payments/${id}/check`),
  /** Jalur uji: hanya jalan selama payment gateway belum disetel di server. */
  testPlan: (plan: "free" | "small" | "pro" | "max", period?: BillingPeriod) =>
    api.post<{ plan: "free" | "small" | "pro" | "max" }>("/billing/test-plan", {
      plan,
      period,
    }),
}
