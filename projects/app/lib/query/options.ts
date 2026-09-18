import { queryOptions } from "@tanstack/react-query"

import { attachmentsApi } from "@/lib/api/attachments"
import { authApi } from "@/lib/api/auth"
import { billingApi } from "@/lib/api/billing"
import { energyApi } from "@/lib/api/energy"
import { channelsApi } from "@/lib/api/channels"
import { foldersApi } from "@/lib/api/folders"
import { calendarApi } from "@/lib/api/calendar"
import { itemsApi } from "@/lib/api/items"
import { memoriesApi } from "@/lib/api/memories"
import { onboardingApi } from "@/lib/api/onboarding"
import { preferencesApi } from "@/lib/api/preferences"
import { pdfToolsApi } from "@/lib/api/pdf-tools"
import type {
  AttachmentsQuery,
  ItemsQuery,
  ItemTagsQuery,
  MemoryNotesQuery,
} from "@/lib/api/types"
import { queryKeys } from "./keys"

/**
 * Definisi query dipakai bersama oleh Server Component (untuk prefetch) dan
 * Client Component (untuk `useQuery`). Satu definisi, jadi key dan fetcher
 * tidak mungkin melenceng di antara keduanya.
 */

export const sessionQuery = () =>
  queryOptions({
    queryKey: queryKeys.session.me(),
    queryFn: () => authApi.me(),
    // Sesi berumur 30 hari; tidak perlu sering diperiksa ulang.
    staleTime: 5 * 60 * 1000,
  })

export const itemsQuery = (query: ItemsQuery = {}) =>
  queryOptions({
    queryKey: queryKeys.items.list(query),
    queryFn: () => itemsApi.list(query),
  })

export const itemNavigationCountsQuery = () =>
  queryOptions({
    queryKey: queryKeys.items.navigationCounts(),
    queryFn: () => itemsApi.navigationCounts(),
    staleTime: 30 * 1000,
  })

/**
 * The filter dropdown outlives any one month, so the tag list is kept fresh
 * for a minute rather than refetched on every arrow press through the grid.
 */
export const itemTagsQuery = (query: ItemTagsQuery = {}) =>
  queryOptions({
    queryKey: queryKeys.items.tags(query),
    queryFn: () => itemsApi.tags(query),
    staleTime: 60 * 1000,
  })

export const itemQuery = (id: string) =>
  queryOptions({
    queryKey: queryKeys.items.detail(id),
    queryFn: () => itemsApi.findOne(id),
  })

/** Sumber kebenaran untuk "pengguna ini sampai layar mana". */
export const onboardingQuery = () =>
  queryOptions({
    queryKey: queryKeys.onboarding.state(),
    queryFn: () => onboardingApi.state(),
    // Selalu ambil ulang saat halaman dibuka: langkahnya bisa maju dari tab
    // lain, dan mengulang layar yang sudah selesai terasa seperti bug.
    staleTime: 0,
  })

export const channelsQuery = () =>
  queryOptions({
    queryKey: queryKeys.channels.list(),
    queryFn: () => channelsApi.list(),
  })

export const calendarConnectionQuery = () =>
  queryOptions({
    queryKey: queryKeys.calendar.connection(),
    queryFn: () => calendarApi.connection(),
  })

export const preferencesQuery = () =>
  queryOptions({
    queryKey: queryKeys.preferences.current(),
    queryFn: () => preferencesApi.get(),
  })

export const attachmentsQuery = (query: AttachmentsQuery = {}) =>
  queryOptions({
    queryKey: queryKeys.attachments.list(query),
    queryFn: () => attachmentsApi.list(query),
  })

export const attachmentsTrashQuery = () =>
  queryOptions({
    queryKey: queryKeys.attachments.trash(),
    queryFn: () => attachmentsApi.trashed(),
  })

/**
 * Seluruh pohon folder sekaligus. Daftarnya kecil, dan breadcrumb maupun
 * dialog pindah butuh bentuk pohonnya sebelum bisa menggambar apa pun —
 * mengambilnya per tingkat berarti satu permintaan per klik.
 */
export const foldersQuery = () =>
  queryOptions({
    queryKey: queryKeys.folders.list(),
    queryFn: () => foldersApi.list(),
  })

export const foldersTrashQuery = () =>
  queryOptions({
    queryKey: queryKeys.folders.trash(),
    queryFn: () => foldersApi.trashed(),
  })

export const pdfCapabilitiesQuery = () =>
  queryOptions({
    queryKey: queryKeys.pdfTools.capabilities(),
    queryFn: pdfToolsApi.capabilities,
    staleTime: 24 * 60 * 60 * 1000,
  })

export const pdfJobsQuery = () =>
  queryOptions({
    queryKey: queryKeys.pdfTools.jobs(),
    queryFn: () => pdfToolsApi.jobs(),
    refetchInterval: (query) =>
      query.state.data?.some((job) => job.status === "running") ? 3000 : false,
  })

/**
 * Pencarian hanya jalan kalau ada yang diketik. `enabled` dipakai supaya
 * halaman kosong tidak memanggil model embedding untuk string kosong.
 */
export const memorySearchQuery = (q: string) =>
  queryOptions({
    queryKey: queryKeys.memories.search(q),
    queryFn: () => memoriesApi.search(q),
    enabled: q.trim().length > 0,
    staleTime: 60 * 1000,
  })

export const memoryNotesQuery = (query: MemoryNotesQuery = {}) =>
  queryOptions({
    queryKey: queryKeys.memories.noteList(query),
    queryFn: () => memoriesApi.listNotes(query),
  })

/** Energy hanya berkurang lewat chat, jadi semenit cukup segar untuk dashboard. */
export const energyQuery = () =>
  queryOptions({
    queryKey: queryKeys.energy.summary(),
    queryFn: () => energyApi.summary(),
    staleTime: 60 * 1000,
  })

export const billingQuery = () =>
  queryOptions({
    queryKey: queryKeys.billing.summary(),
    queryFn: () => billingApi.summary(),
  })

/** Channel jarang berubah; server sendiri menyimpannya 10 menit. */
export const paymentChannelsQuery = () =>
  queryOptions({
    queryKey: queryKeys.billing.channels(),
    queryFn: () => billingApi.channels(),
    staleTime: 5 * 60 * 1000,
  })

export const paymentsQuery = () =>
  queryOptions({
    queryKey: queryKeys.billing.payments(),
    queryFn: () => billingApi.payments(),
  })

export const paymentQuery = (id: string) =>
  queryOptions({
    queryKey: queryKeys.billing.payment(id),
    queryFn: () => billingApi.payment(id),
  })
