import { api } from "./client"
import type { MemorySearch } from "./types"

export const memoriesApi = {
  search: (q: string, limit?: number) =>
    api.get<MemorySearch>("/memories/search", { params: { q, limit } }),
}
