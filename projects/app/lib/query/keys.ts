import type {
  AttachmentsQuery,
  ItemsQuery,
  ItemTagsQuery,
  MemoryNotesQuery,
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
    navigationCounts: () =>
      [...queryKeys.items.all, "navigation-counts"] as const,
    details: () => [...queryKeys.items.all, "detail"] as const,
    detail: (id: string) => [...queryKeys.items.details(), id] as const,
    tags: (query: ItemTagsQuery = {}) =>
      [...queryKeys.items.all, "tags", normalize(query)] as const,
  },

  channels: {
    all: ["channels"] as const,
    list: () => [...queryKeys.channels.all, "list"] as const,
  },

  calendar: {
    all: ["calendar"] as const,
    connection: () => [...queryKeys.calendar.all, "connection"] as const,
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
    trash: () => [...queryKeys.attachments.all, "trash"] as const,
  },

  folders: {
    all: ["folders"] as const,
    list: () => [...queryKeys.folders.all, "list"] as const,
    trash: () => [...queryKeys.folders.all, "trash"] as const,
  },

  memories: {
    all: ["memories"] as const,
    notes: () => [...queryKeys.memories.all, "notes"] as const,
    noteList: (query: MemoryNotesQuery = {}) =>
      [...queryKeys.memories.notes(), normalize(query)] as const,
    searches: () => [...queryKeys.memories.all, "search"] as const,
    search: (q: string) => [...queryKeys.memories.searches(), q] as const,
  },

  energy: {
    all: ["energy"] as const,
    summary: () => [...queryKeys.energy.all, "summary"] as const,
  },

  billing: {
    all: ["billing"] as const,
    summary: () => [...queryKeys.billing.all, "summary"] as const,
    channels: () => [...queryKeys.billing.all, "channels"] as const,
    payments: () => [...queryKeys.billing.all, "payments"] as const,
    payment: (id: string) => [...queryKeys.billing.payments(), id] as const,
  },

  finance: {
    all: ["finance"] as const,
    transactions: () => [...queryKeys.finance.all, "transactions"] as const,
    budgets: () => [...queryKeys.finance.all, "budgets"] as const,
    summary: (from: string, to: string) =>
      [...queryKeys.finance.all, "summary", from, to] as const,
  },

  pdfTools: {
    all: ["pdf-tools"] as const,
    capabilities: () => [...queryKeys.pdfTools.all, "capabilities"] as const,
    jobs: () => [...queryKeys.pdfTools.all, "jobs"] as const,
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
  query: ItemsQuery | ItemTagsQuery | AttachmentsQuery | MemoryNotesQuery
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
