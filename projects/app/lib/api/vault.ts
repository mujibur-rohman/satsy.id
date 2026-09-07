import { api } from "./client"
import type {
  Attachment,
  AttachmentPage,
  AttachmentUrl,
  OpenedVaultEntry,
  VaultEntry,
  VaultEntryInput,
  VaultEntryPage,
  VaultQuery,
  VaultStorage,
} from "./types"

/**
 * Brankas (F07). Dua hal di sini sengaja tidak simetris dengan API lain:
 *
 * `open` memakai POST walaupun cuma membaca, karena GET adalah yang di-prefetch
 * browser, di-cache proxy, dan diingat riwayat — tiga hal yang tidak boleh
 * terjadi pada nomor rekening seseorang tanpa dia minta. Dan `list` tidak
 * pernah membawa isi, jadi halaman bisa dirender tanpa membuka apa pun.
 */
export const vaultApi = {
  list: (query: VaultQuery = {}) =>
    api.get<VaultEntryPage>("/vault", { params: { ...query } }),
  create: (input: VaultEntryInput) => api.post<VaultEntry>("/vault", input),
  open: (id: string) => api.post<OpenedVaultEntry>(`/vault/${id}/open`),
  update: (id: string, input: Partial<VaultEntryInput>) =>
    api.patch<VaultEntry>(`/vault/${id}`, input),
  remove: (id: string) => api.delete<void>(`/vault/${id}`),
  /** Memindahkan memori biasa ke brankas, atau mengeluarkannya. */
  setMemoryVault: (id: string, isVault: boolean) =>
    api.post<VaultEntry>(`/vault/memories/${id}`, { isVault }),

  listFiles: (query: VaultQuery = {}) =>
    api.get<AttachmentPage>("/vault/files", { params: { ...query } }),
  setFileVault: (id: string, isVault: boolean) =>
    api.patch<Attachment>(`/vault/files/${id}`, { isVault }),
  fileUrl: (id: string) => api.post<AttachmentUrl>(`/vault/files/${id}/url`),

  storage: () => api.get<VaultStorage>("/vault/storage"),
}
