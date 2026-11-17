"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "@/components/mantine/notifications"

import { useI18n } from "@/components/locale-provider"
import { attachmentsApi } from "@/lib/api/attachments"
import { messageForUser } from "@/lib/api/error"
import { foldersApi } from "@/lib/api/folders"
import { queryKeys } from "@/lib/query/keys"

export type FileSelection = { fileIds: string[]; folderIds: string[] }

function useSelectionMutation<T>(
  mutationFn: (input: T) => Promise<void>,
  success: [string, string]
) {
  const { t } = useI18n()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn,
    onSuccess: () => toast.success(t(...success)),
    onError: (error) =>
      toast.error(
        error instanceof Error && error.name === "SelectionError"
          ? error.message
          : messageForUser(error)
      ),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.attachments.all })
      queryClient.invalidateQueries({ queryKey: queryKeys.folders.all })
    },
  })
}

export function useMoveFileSelection() {
  const { t } = useI18n()

  return useSelectionMutation(
    async ({
      fileIds,
      folderIds,
      targetId,
    }: FileSelection & { targetId: string | null }) => {
      const results = await Promise.allSettled([
        ...(fileIds.length ? [attachmentsApi.move(fileIds, targetId)] : []),
        ...folderIds.map((id) => foldersApi.update(id, { parentId: targetId })),
      ])
      const failures = results.filter((result) => result.status === "rejected")

      if (failures.length) {
        if (results.length === 1) throw failures[0].reason
        const error = new Error(
          t(
            `${failures.length} tindakan gagal. Periksa item yang masih ada, lalu coba lagi.`,
            `${failures.length} actions failed. Check the remaining items and try again.`
          )
        )
        error.name = "SelectionError"
        throw error
      }
    },
    ["Pilihan dipindahkan", "Selection moved"]
  )
}

export function useTrashFileSelection() {
  const { t } = useI18n()

  return useSelectionMutation(
    async ({ fileIds, folderIds }: FileSelection) => {
      const results = await Promise.allSettled([
        ...fileIds.map((id) => attachmentsApi.trash(id)),
        ...folderIds.map((id) => foldersApi.trash(id)),
      ])
      const failures = results.filter((result) => result.status === "rejected")

      if (failures.length) {
        const error = new Error(
          t(
            `${failures.length} item gagal dipindahkan ke sampah.`,
            `${failures.length} items could not be moved to trash.`
          )
        )
        error.name = "SelectionError"
        throw error
      }
    },
    ["Pilihan masuk sampah", "Selection moved to trash"]
  )
}
