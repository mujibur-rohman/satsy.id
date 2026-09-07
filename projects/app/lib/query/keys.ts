import type {
  AttachmentsQuery,
  ItemsQuery,
  MemoryNotesQuery,
  VaultQuery,
} from "@/lib/api/types"

/**
 * Satu tempat untuk semua query key. Kunci disusun dari yang umum ke yang
 * khusus, supaya `invalidateQueries({ queryKey: queryKeys.items.all })`
 * membatalkan seluruh daftar item sekaligus.
 */
export const queryKeys = {
  session: {
    all: ["session"] as const,
    me: () => [...queryKeys.session.all, "me"] as const,
  },

  items: {
    all: ["items"] as const,
    lists: () => [...queryKeys.items.all, "list"] as const,
    list: (query: ItemsQuery = {}) =>
      [...queryKeys.items.lists(), normalize(query)] as const,
    details: () => [...queryKeys.items.all, "detail"] as const,
    detail: (id: string) => [...queryKeys.items.details(), id] as const,
  },

  channels: {
    all: ["channels"] as const,
    list: () => [...queryKeys.channels.all, "list"] as const,
  },

  preferences: {
    all: ["preferences"] as const,
    current: () => [...queryKeys.preferences.all, "current"] as const,
  },

  attachments: {
    all: ["attachments"] as const,
    lists: () => [...queryKeys.attachments.all, "list"] as const,
    list: (query: AttachmentsQuery = {}) =>
      [...queryKeys.attachments.lists(), normalize(query)] as const,
  },

  memories: {
    all: ["memories"] as const,
    notes: () => [...queryKeys.memories.all, "notes"] as const,
    noteList: (query: MemoryNotesQuery = {}) =>
      [...queryKeys.memories.notes(), normalize(query)] as const,
    searches: () => [...queryKeys.memories.all, "search"] as const,
    search: (q: string) => [...queryKeys.memories.searches(), q] as const,
  },

  vault: {
    all: ["vault"] as const,
    lists: () => [...queryKeys.vault.all, "list"] as const,
    list: (query: VaultQuery = {}) =>
      [...queryKeys.vault.lists(), normalize(query)] as const,
    files: () => [...queryKeys.vault.all, "files"] as const,
    storage: () => [...queryKeys.vault.all, "storage"] as const,
  },

  billing: {
    all: ["billing"] as const,
    summary: () => [...queryKeys.billing.all, "summary"] as const,
  },

  onboarding: {
    all: ["onboarding"] as const,
    state: () => [...queryKeys.onboarding.all, "state"] as const,
  },
} as const

/**
 * Kunci harus stabil: `{ limit: 20, kind: ['task'] }` dan
 * `{ kind: ['task'], limit: 20 }` adalah query yang sama, jadi field diurutkan
 * dan yang kosong dibuang.
 */
function normalize(
  query: ItemsQuery | AttachmentsQuery | MemoryNotesQuery | VaultQuery
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(query)
      .filter(([, value]) =>
        Array.isArray(value)
          ? value.length > 0
          : value !== undefined && value !== null && value !== ""
      )
      .sort(([a], [b]) => a.localeCompare(b))
  )
}
