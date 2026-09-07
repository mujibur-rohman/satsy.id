import { api } from "./client"
import type {
  MemoryNote,
  MemoryNoteInput,
  MemoryNotePage,
  MemoryNotesQuery,
  MemorySearch,
} from "./types"

export const memoriesApi = {
  listNotes: (query: MemoryNotesQuery = {}) =>
    api.get<MemoryNotePage>("/memories", { params: { ...query } }),
  createNote: (input: MemoryNoteInput) =>
    api.post<MemoryNote>("/memories", input),
  updateNote: (id: string, input: Partial<MemoryNoteInput>) =>
    api.patch<MemoryNote>(`/memories/${id}`, input),
  removeNote: (id: string) => api.delete<void>(`/memories/${id}`),
  search: (q: string, limit?: number) =>
    api.get<MemorySearch>("/memories/search", { params: { q, limit } }),
}
