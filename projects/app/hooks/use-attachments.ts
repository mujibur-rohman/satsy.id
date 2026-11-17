"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "@/components/mantine/notifications"

import { useI18n } from "@/components/locale-provider"
import { attachmentsApi } from "@/lib/api/attachments"
import { messageForUser } from "@/lib/api/error"
import type { AttachmentsQuery } from "@/lib/api/types"
import { queryKeys } from "@/lib/query/keys"
import { attachmentsQuery, attachmentsTrashQuery } from "@/lib/query/options"

export function useAttachments(query: AttachmentsQuery = {}) {
  return useQuery(attachmentsQuery(query))
}

export function useTrashedAttachments() {
  return useQuery(attachmentsTrashQuery())
}

/**
 * Meminta tautan bertanda tangan lalu membuka berkasnya di tab baru.
 *
 * Tautannya tidak pernah masuk state: umurnya lima menit dan ia mewakili
 * berkas privat, jadi ia diminta saat diklik dan langsung dipakai.
 */
export function useDownloadAttachment() {
  return useMutation({
    mutationFn: async (id: string) => {
      const { url } = await attachmentsApi.downloadUrl(id, true)

      window.open(url, "_blank", "noopener,noreferrer")
    },
    onError: (error) => toast.error(messageForUser(error)),
  })
}

/** Daftar berkas dan hitungan isi folder selalu berubah bersamaan. */
function useFileMutation<TVariables, TData>(
  mutationFn: (variables: TVariables) => Promise<TData>,
  message?: [string, string]
) {
  const { t } = useI18n()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.attachments.all })
      queryClient.invalidateQueries({ queryKey: queryKeys.folders.all })
      if (message) toast.success(t(...message))
    },
    onError: (error) => toast.error(messageForUser(error)),
  })
}

export function useRenameAttachment() {
  return useFileMutation(
    ({ id, filename }: { id: string; filename: string }) =>
      attachmentsApi.update(id, { filename }),
    ["Nama file diganti", "File renamed"]
  )
}

export function useMoveAttachments() {
  return useFileMutation(
    ({ ids, folderId }: { ids: string[]; folderId: string | null }) =>
      attachmentsApi.move(ids, folderId),
    ["File dipindah", "Files moved"]
  )
}

export function useTrashAttachment() {
  return useFileMutation(attachmentsApi.trash, [
    "File masuk sampah",
    "File moved to trash",
  ])
}

export function useTrashAttachments() {
  const { t } = useI18n()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (ids: string[]) => {
      const results = await Promise.allSettled(ids.map(attachmentsApi.trash))
      const failed = results.filter((result) => result.status === "rejected")

      if (failed.length)
        throw new Error(
          t(
            `${failed.length} file gagal dipindahkan ke sampah`,
            `${failed.length} file${failed.length === 1 ? "" : "s"} could not be moved to trash`
          )
        )
    },
    onSuccess: () =>
      toast.success(t("File masuk sampah", "Files moved to trash")),
    onError: (error) => toast.error(error.message),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.attachments.all })
      queryClient.invalidateQueries({ queryKey: queryKeys.folders.all })
    },
  })
}

export function useRestoreAttachment() {
  return useFileMutation(attachmentsApi.restore, [
    "File dipulihkan",
    "File restored",
  ])
}

export function usePurgeAttachment() {
  return useFileMutation(attachmentsApi.purge, [
    "File dihapus permanen",
    "File permanently deleted",
  ])
}

/**
 * Membuat tautan berbagi, lalu menyalinnya.
 *
 * Menyalin adalah bagian dari aksinya, bukan langkah kedua: yang diminta
 * pengguna adalah tautan di papan klip, dan menampilkannya saja berarti dia
 * harus menyorotnya sendiri.
 */
export function useShareAttachment() {
  const { t } = useI18n()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (id: string) => {
      const link = await attachmentsApi.share(id)

      if (link.url) await copyToClipboard(link.url)

      return link
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.attachments.all })
      toast.success(t("Tautan disalin", "Link copied"))
    },
    onError: (error) => toast.error(messageForUser(error)),
  })
}

export function useUnshareAttachment() {
  return useFileMutation(attachmentsApi.unshare, [
    "Tautan dicabut",
    "Link revoked",
  ])
}

export function useUploadAttachment() {
  return useFileMutation(
    ({ file, folderId }: { file: File; folderId: string | null }) =>
      attachmentsApi.upload(file, folderId)
  )
}

/**
 * `navigator.clipboard` butuh konteks aman dan izin; kalau ditolak, textarea
 * tersembunyi masih bekerja di mana pun. Tautan yang tidak jadi tersalin
 * adalah kegagalan yang harus terdengar, jadi kegagalannya dilempar.
 */
export async function copyToClipboard(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text)

    return
  } catch {
    // Jatuh ke cara lama di bawah.
  }

  const field = document.createElement("textarea")

  field.value = text
  field.setAttribute("readonly", "")
  field.style.position = "fixed"
  field.style.opacity = "0"
  document.body.append(field)
  field.select()

  const copied = document.execCommand("copy")

  field.remove()

  if (!copied) throw new Error("clipboard unavailable")
}
