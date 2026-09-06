import { api } from "./client"
import type {
  Attachment,
  AttachmentPage,
  AttachmentsQuery,
  AttachmentUrl,
} from "./types"

export const attachmentsApi = {
  list: (query: AttachmentsQuery = {}) =>
    api.get<AttachmentPage>("/attachments", { params: { ...query } }),

  /**
   * Tautan unduh bertanda tangan, umurnya pendek. Diminta saat diklik, tidak
   * disimpan — begitu ia ada di state, ia ikut ke mana pun state itu pergi.
   */
  downloadUrl: (id: Attachment["id"]) =>
    api.get<AttachmentUrl>(`/attachments/${id}/url`),
}
