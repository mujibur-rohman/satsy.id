"use client"

import { useMutation, useQuery } from "@tanstack/react-query"
import { toast } from "sonner"

import { attachmentsApi } from "@/lib/api/attachments"
import { messageForUser } from "@/lib/api/error"
import type { AttachmentsQuery } from "@/lib/api/types"
import { attachmentsQuery } from "@/lib/query/options"

export function useAttachments(query: AttachmentsQuery = {}) {
  return useQuery(attachmentsQuery(query))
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
      const { url } = await attachmentsApi.downloadUrl(id)

      window.open(url, "_blank", "noopener,noreferrer")
    },
    onError: (error) => toast.error(messageForUser(error)),
  })
}
