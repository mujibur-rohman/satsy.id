"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "@/components/mantine/notifications"

import { authApi } from "@/lib/api/auth"
import { dataPrivacyApi, type DataExportFormat } from "@/lib/api/data-privacy"
import { messageForUser } from "@/lib/api/error"
import { useI18n } from "@/components/locale-provider"

export function useDataExport() {
  const { t } = useI18n()
  return useMutation({
    mutationFn: (format: DataExportFormat) => dataPrivacyApi.export(format),
    onSuccess: ({ blob, filename }) => {
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement("a")
      anchor.href = url
      anchor.download = filename
      document.body.append(anchor)
      anchor.click()
      anchor.remove()
      URL.revokeObjectURL(url)
      toast.success(t("Ekspor berhasil diunduh", "Export downloaded"))
    },
    onError: (error) => toast.error(messageForUser(error)),
  })
}

export function useDeleteAccount() {
  const { isEnglish } = useI18n()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: () =>
      dataPrivacyApi.deleteAccount(isEnglish ? "DELETE ACCOUNT" : "HAPUS AKUN"),
    onSuccess: () => {
      queryClient.clear()
      void authApi.logout().finally(() => {
        window.location.href = "/"
      })
    },
    onError: (error) => toast.error(messageForUser(error)),
  })
}
