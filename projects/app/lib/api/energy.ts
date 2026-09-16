import { api } from "./client"
import type { EnergySummary } from "./types"

export const energyApi = {
  /** Jatah, pemakaian, dan tanggal isi ulang energy bulan ini. */
  summary: () => api.get<EnergySummary>("/energy"),
}
