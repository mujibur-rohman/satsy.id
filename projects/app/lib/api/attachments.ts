import { api, apiFetch } from "./client"
import type {
  Attachment,
  AttachmentPage,
  AttachmentsQuery,
  AttachmentUrl,
  ShareLink,
  SharedFile,
} from "./types"

export const attachmentsApi = {
  list: (query: AttachmentsQuery = {}) =>
    api.get<AttachmentPage>("/attachments", { params: { ...query } }),

  trashed: () => api.get<AttachmentPage>("/attachments/trash"),

  /**
   * Tautan unduh bertanda tangan, umurnya pendek. Diminta saat diklik, tidak
   * disimpan — begitu ia ada di state, ia ikut ke mana pun state itu pergi.
   */
  downloadUrl: (id: Attachment["id"], download = false) =>
    api.get<AttachmentUrl>(`/attachments/${id}/url`, {
      params: download ? { download: true } : undefined,
    }),

  update: (
    id: Attachment["id"],
    patch: { filename?: string; folderId?: string | null }
  ) => api.patch<Attachment>(`/attachments/${id}`, patch),

  /** Satu tarikan bisa membawa banyak berkas sekaligus. */
  move: (ids: Attachment["id"][], folderId: string | null) =>
    api.post<{ moved: number }>("/attachments/move", { ids, folderId }),

  trash: (id: Attachment["id"]) => api.delete<void>(`/attachments/${id}`),

  restore: (id: Attachment["id"]) =>
    api.post<void>(`/attachments/${id}/restore`),

  purge: (id: Attachment["id"]) =>
    api.delete<void>(`/attachments/${id}/permanent`),

  share: (id: Attachment["id"]) =>
    api.post<ShareLink>(`/attachments/${id}/share`),

  unshare: (id: Attachment["id"]) =>
    api.delete<ShareLink>(`/attachments/${id}/share`),

  /** Terbuka tanpa sesi: yang pegang tautannya, itu izinnya. */
  shared: (token: string) =>
    api.get<SharedFile>(`/attachments/shared/${token}`),

  sharedUrl: (token: string) =>
    api.get<AttachmentUrl>(`/attachments/shared/${token}/url`),

  /**
   * Unggahan dikirim sebagai multipart, jadi ia melewati pembungkus JSON di
   * `api` dan memakai `apiFetch` langsung — `content-type` harus ditentukan
   * browser sendiri supaya boundary-nya ikut.
   */
  upload: (file: File, folderId: string | null) => {
    const form = new FormData()

    form.set("file", file)
    if (folderId) form.set("folderId", folderId)

    return apiFetch<Attachment>("/attachments/upload", {
      method: "POST",
      rawBody: form,
    })
  },
}
