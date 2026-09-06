import type { Metadata } from "next"

import { MemorySearch } from "@/components/dashboard/memory-search"

export const metadata: Metadata = {
  title: "Pencarian",
}

/**
 * F10 §5, memakai pencarian hybrid yang sama dengan F06 — vektor dan teks
 * penuh digabung, karena satu saja selalu meleset: yang satu buta pada nomor
 * invoice, yang lain buta pada parafrase.
 *
 * Tidak ada prefetch di server: tanpa kata kunci tidak ada yang bisa diambil.
 */
export default function Page() {
  return (
    <>
      <header className="flex flex-col gap-2">
        <h1 className="text-h1 text-foreground">Pencarian</h1>
        <p className="max-w-[60ch] text-body text-pretty text-muted-foreground">
          Satu kotak untuk semua yang Satsy ingat — termasuk isi dokumen yang
          pernah kamu kirim.
        </p>
      </header>

      <MemorySearch />
    </>
  )
}
