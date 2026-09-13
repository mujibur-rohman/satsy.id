import { Skeleton } from "@/components/ui/skeleton"

/**
 * Halaman ini menunggu sesi dan harga dari API sebelum tampil. Tanpa kerangka
 * ini, klik "Pilih Max" terasa tidak melakukan apa-apa sampai server selesai.
 */
export default function Loading() {
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-5xl flex-col gap-6 px-4 py-4 sm:gap-8 sm:px-8 sm:py-8">
      <Skeleton className="h-11 w-48" />
      <div className="flex flex-col gap-3">
        <Skeleton className="h-9 w-72 max-w-full" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
        <Skeleton className="h-[560px] w-full rounded-3xl" />
        <Skeleton className="h-80 w-full rounded-3xl" />
      </div>
    </main>
  )
}
