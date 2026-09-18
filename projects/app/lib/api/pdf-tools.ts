import { api } from "./client"
import type { PdfCapability, PdfJob } from "./types"

export const pdfToolsApi = {
  capabilities: () =>
    api.get<{ capabilities: PdfCapability[] }>("/pdf-tools/capabilities"),
  jobs: (limit = 30) => api.get<PdfJob[]>("/pdf-tools/jobs", { params: { limit } }),
}
