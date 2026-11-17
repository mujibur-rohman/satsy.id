"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "@/components/mantine/notifications"

import { useI18n } from "@/components/locale-provider"
import { messageForUser } from "@/lib/api/error"
import { foldersApi } from "@/lib/api/folders"
import { queryKeys } from "@/lib/query/keys"
import { foldersQuery, foldersTrashQuery } from "@/lib/query/options"

export function useFolders() {
  return useQuery(foldersQuery())
}

export function useTrashedFolders() {
  return useQuery(foldersTrashQuery())
}

/**
 * Setiap perubahan folder ikut membatalkan daftar berkas.
 *
 * Memindahkan folder memindahkan isinya, dan menghapus folder membuang
 * isinya — dua daftar itu tidak pernah berubah sendiri-sendiri.
 */
function useFolderMutation<TVariables, TData>(
  mutationFn: (variables: TVariables) => Promise<TData>,
  message: [string, string]
) {
  const { t } = useI18n()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.folders.all })
      queryClient.invalidateQueries({ queryKey: queryKeys.attachments.all })
      toast.success(t(...message))
    },
    onError: (error) => toast.error(messageForUser(error)),
  })
}

export function useCreateFolder() {
  return useFolderMutation(foldersApi.create, [
    "Folder dibuat",
    "Folder created",
  ])
}

export function useRenameFolder() {
  return useFolderMutation(
    ({ id, name }: { id: string; name: string }) =>
      foldersApi.update(id, { name }),
    ["Nama folder diganti", "Folder renamed"]
  )
}

export function useMoveFolder() {
  return useFolderMutation(
    ({ id, parentId }: { id: string; parentId: string | null }) =>
      foldersApi.update(id, { parentId }),
    ["Folder dipindah", "Folder moved"]
  )
}

export function useTrashFolder() {
  return useFolderMutation(foldersApi.trash, [
    "Folder masuk sampah",
    "Folder moved to trash",
  ])
}

export function useRestoreFolder() {
  return useFolderMutation(foldersApi.restore, [
    "Folder dipulihkan",
    "Folder restored",
  ])
}
