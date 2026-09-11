import { api } from "./client"
import type { Folder, FolderList } from "./types"

export const foldersApi = {
  list: () => api.get<FolderList>("/folders"),

  /** Isi tempat sampah: folder yang dibuang, bukan isinya yang ikut terbawa. */
  trashed: () => api.get<FolderList>("/folders", { params: { trashed: true } }),

  /** Jalur dari paling atas sampai folder ini, untuk breadcrumb. */
  path: (id: Folder["id"]) => api.get<FolderList>(`/folders/${id}/path`),

  create: (input: { name: string; parentId?: string | null }) =>
    api.post<Folder>("/folders", input),

  update: (
    id: Folder["id"],
    patch: { name?: string; parentId?: string | null }
  ) => api.patch<Folder>(`/folders/${id}`, patch),

  trash: (id: Folder["id"]) => api.delete<void>(`/folders/${id}`),

  restore: (id: Folder["id"]) => api.post<void>(`/folders/${id}/restore`),
}
