import { api } from "./client"
import { ApiError } from "./error"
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

  /** File bytes go straight to storage; the API receives only metadata. */
  upload: async (file: File, folderId: string | null) => {
    if (!file.size || file.size > 50 * 1024 * 1024) {
      throw new ApiError(400, {
        message: "File harus berukuran 1 byte sampai 50 MB",
      })
    }
    const mimeType = file.type || "application/octet-stream"
    const ticket = await api.post<{
      url: string
      token: string
      headers: Record<string, string>
    }>("/attachments/upload/presign", {
      filename: file.name,
      mimeType,
      sizeBytes: file.size,
      folderId,
    })
    const response = await fetch(ticket.url, {
      method: "PUT",
      headers: ticket.headers,
      body: file,
    })
    if (!response.ok)
      throw new ApiError(400, {
        message: "Unggahan ke penyimpanan gagal. Coba lagi.",
      })
    return api.post<Attachment>("/attachments/upload/complete", {
      token: ticket.token,
    })
  },

  startMultipart: (file: File, folderId: string | null) =>
    api.post<{ token: string; uploadId: string; partSize: number }>(
      "/attachments/upload/multipart/start",
      {
        filename: file.name,
        mimeType: file.type || "application/octet-stream",
        sizeBytes: file.size,
        folderId,
      }
    ),

  signPart: (token: string, uploadId: string, partNumber: number) =>
    api.post<{ url: string }>("/attachments/upload/multipart/part", {
      token,
      uploadId,
      partNumber,
    }),

  completeMultipart: (token: string, uploadId: string) =>
    api.post<Attachment>("/attachments/upload/multipart/complete", {
      token,
      uploadId,
    }),

  cancelMultipart: (token: string, uploadId: string) =>
    api.post<void>("/attachments/upload/multipart/cancel", {
      token,
      uploadId,
    }),
}
