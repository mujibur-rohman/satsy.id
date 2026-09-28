import { MemorySearch } from "@/components/dashboard/memory-search"
import { Localized } from "@/components/localized"
import { localizedAccountMetadata } from "@/lib/metadata"

export const generateMetadata = () =>
  localizedAccountMetadata("Pencarian", "Search")

/**
 * F10 §5, memakai pencarian hybrid yang sama dengan F06 — vektor dan teks
 * penuh digabung, karena satu saja selalu meleset: yang satu buta pada nomor
 * invoice, yang lain buta pada parafrase.
 *
 * Tidak ada prefetch di server: tanpa kata kunci tidak ada yang bisa diambil.
 */
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>
}) {
  const params = await searchParams
  const query = (
    Array.isArray(params.q) ? (params.q[0] ?? "") : (params.q ?? "")
  ).trim()

  return (
    <>
      <header className="flex flex-col gap-2">
        <h1 className="text-h1 text-foreground">
          <Localized id="Pencarian" en="Search" />
        </h1>
        <p className="max-w-[60ch] text-body text-pretty text-muted-foreground">
          <Localized
            id="Satu kotak untuk semua yang Satsy ingat — termasuk isi dokumen yang pernah kamu kirim."
            en="One search box for everything Satsy remembers — including documents you have sent."
          />
        </p>
      </header>

      <MemorySearch key={query} initialQuery={query} />
    </>
  )
}
