import {
  HydrationBoundary,
  dehydrate,
  type FetchQueryOptions,
} from "@tanstack/react-query"

import { getQueryClient } from "./client"

/**
 * Dipakai dari Server Component: ambil data lebih dulu di server, lalu serahkan
 * cache-nya ke klien. Komponen klien di dalamnya memanggil `useQuery` dengan
 * definisi yang sama dan langsung mendapat data — tanpa loading kedua.
 *
 * ```tsx
 * export default async function Page() {
 *   return (
 *     <Hydrate queries={[itemsQuery({ kind: ["task"] })]}>
 *       <ItemList />
 *     </Hydrate>
 *   )
 * }
 * ```
 */
export async function Hydrate({
  queries,
  children,
}: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  queries: FetchQueryOptions<any, any, any, any>[]
  children: React.ReactNode
}) {
  const queryClient = getQueryClient()

  // Berjalan paralel, dan kegagalan satu query tidak menjatuhkan halaman —
  // komponen klien akan mencoba lagi sendiri.
  await Promise.all(queries.map((query) => queryClient.prefetchQuery(query)))

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      {children}
    </HydrationBoundary>
  )
}
