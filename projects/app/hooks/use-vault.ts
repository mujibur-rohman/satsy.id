"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { messageForUser } from "@/lib/api/error"
import { vaultApi } from "@/lib/api/vault"
import type { VaultEntryInput, VaultQuery } from "@/lib/api/types"
import { queryKeys } from "@/lib/query/keys"
import {
  vaultFilesQuery,
  vaultQuery,
  vaultStorageQuery,
} from "@/lib/query/options"
import { useI18n } from "@/components/locale-provider"

export function useVault(query: VaultQuery = {}) {
  return useQuery(vaultQuery(query))
}

export function useVaultFiles() {
  return useQuery(vaultFilesQuery())
}

export function useVaultStorage() {
  return useQuery(vaultStorageQuery())
}

/**
 * Membuka satu isi adalah mutation, bukan query, dan itu disengaja: hasilnya
 * tidak boleh mendarat di cache react-query, tempat ia akan bertahan di memori
 * tab selama pengguna berpindah halaman. Isinya hidup di state komponen yang
 * memintanya, lalu hilang bersama komponen itu.
 */
export function useOpenVaultEntry() {
  return useMutation({
    mutationFn: vaultApi.open,
    onError: (error) => toast.error(messageForUser(error)),
  })
}

export function useCreateVaultEntry() {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: vaultApi.create,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.vault.all })
      toast.success(t("Tersimpan di brankas", "Saved to vault"))
    },
    onError: (error) => toast.error(messageForUser(error)),
  })
}

export function useUpdateVaultEntry() {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...input }: Partial<VaultEntryInput> & { id: string }) =>
      vaultApi.update(id, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.vault.all })
      toast.success(t("Perubahan tersimpan", "Changes saved"))
    },
    onError: (error) => toast.error(messageForUser(error)),
  })
}

export function useDeleteVaultEntry() {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: vaultApi.remove,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.vault.all })
      toast.success(t("Dihapus dari brankas", "Removed from vault"))
    },
    onError: (error) => toast.error(messageForUser(error)),
  })
}

/** Mengeluarkan berkas dari brankas — undo untuk penandaan otomatis (F07 §8). */
export function useSetFileVault() {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, isVault }: { id: string; isVault: boolean }) =>
      vaultApi.setFileVault(id, isVault),
    onSuccess: (_data, { isVault }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.vault.all })
      queryClient.invalidateQueries({ queryKey: queryKeys.attachments.all })
      toast.success(
        isVault
          ? t("Berkas dipindah ke brankas", "File moved to vault")
          : t("Berkas dikeluarkan dari brankas", "File removed from vault")
      )
    },
    onError: (error) => toast.error(messageForUser(error)),
  })
}

export function useOpenVaultFile() {
  return useMutation({
    mutationFn: vaultApi.fileUrl,
    onError: (error) => toast.error(messageForUser(error)),
  })
}
