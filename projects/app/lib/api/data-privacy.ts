import { api } from "./client"

export type DataExportFormat = "json" | "csv"

export const dataPrivacyApi = {
  export: (format: DataExportFormat) =>
    api.download("/users/data-export", { params: { format } }),
  deleteAccount: (confirmation: string) =>
    api.delete<void>("/users/account", { body: { confirmation } }),
}
