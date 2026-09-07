import { queryOptions } from "@tanstack/react-query"

import { attachmentsApi } from "@/lib/api/attachments"
import { authApi } from "@/lib/api/auth"
import { billingApi } from "@/lib/api/billing"
import { channelsApi } from "@/lib/api/channels"
import { itemsApi } from "@/lib/api/items"
import { memoriesApi } from "@/lib/api/memories"
import { onboardingApi } from "@/lib/api/onboarding"
import { preferencesApi } from "@/lib/api/preferences"
import { vaultApi } from "@/lib/api/vault"
import type {
  AttachmentsQuery,
  ItemsQuery,
  MemoryNotesQuery,
  VaultQuery,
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

/**
 * Daftar brankas: judul dan tag saja. Isinya tidak pernah ikut, jadi query ini
 * aman disimpan di cache klien seperti daftar lain (F07 §4).
 */
export const vaultQuery = (query: VaultQuery = {}) =>
  queryOptions({
    queryKey: queryKeys.vault.list(query),
    queryFn: () => vaultApi.list(query),
  })

export const vaultFilesQuery = () =>
  queryOptions({
    queryKey: queryKeys.vault.files(),
    queryFn: () => vaultApi.listFiles(),
  })

export const vaultStorageQuery = () =>
  queryOptions({
    queryKey: queryKeys.vault.storage(),
    queryFn: () => vaultApi.storage(),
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

export const billingQuery = () =>
  queryOptions({
    queryKey: queryKeys.billing.summary(),
    queryFn: () => billingApi.summary(),
  })
