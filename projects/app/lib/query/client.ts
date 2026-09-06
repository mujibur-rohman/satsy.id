import {
  QueryClient,
  defaultShouldDehydrateQuery,
  isServer,
} from "@tanstack/react-query"

import { ApiError } from "@/lib/api/error"

export function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // Cukup panjang supaya data yang di-prefetch di server tidak langsung
        // diambil ulang begitu komponen klien terpasang.
        staleTime: 60 * 1000,
        gcTime: 5 * 60 * 1000,
        refetchOnWindowFocus: true,
        retry: (failureCount, error) => {
          // 4xx berarti permintaannya yang salah; mengulang tidak menolong.
          if (error instanceof ApiError && error.isClientError) {
            return false
          }

          return failureCount < 2
        },
      },
      mutations: {
        // Mutasi tidak pernah diulang otomatis: mengirim dua kali lebih
        // berbahaya daripada gagal sekali.
        retry: false,
      },
      dehydrate: {
        // Ikut mengirim query yang masih pending supaya prefetch tanpa await
        // bisa di-stream dari Server Component.
        shouldDehydrateQuery: (query) =>
          defaultShouldDehydrateQuery(query) ||
          query.state.status === "pending",
      },
    },
  })
}

let browserQueryClient: QueryClient | undefined

/**
 * Di server selalu klien baru per permintaan, supaya cache tidak bocor antar
 * pengguna. Di browser satu singleton, supaya render ulang React tidak
 * membuang cache yang sudah ada.
 */
export function getQueryClient() {
  if (isServer) {
    return makeQueryClient()
  }

  browserQueryClient ??= makeQueryClient()

  return browserQueryClient
}
