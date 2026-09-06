"use client"

import { useEffect, useState } from "react"
import { SearchIcon } from "lucide-react"

import { MemoryHit } from "@/components/dashboard/memory-hit"
import { Mascot } from "@/components/mascot"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { useMemorySearch } from "@/hooks/use-memory-search"

/** Cukup untuk menyelesaikan satu kata, tidak cukup untuk terasa lambat. */
const DEBOUNCE_MS = 300

const EXAMPLES = ["nomor invoice", "password wifi kantor", "jatuh tempo vendor"]

export function MemorySearch() {
  const [typed, setTyped] = useState("")
  const [query, setQuery] = useState("")
  const { data, isFetching, isError } = useMemorySearch(query)

  // Satu permintaan per jeda mengetik: tiap pencarian memanggil model
  // embedding, jadi mengetik delapan huruf tidak boleh jadi delapan panggilan.
  useEffect(() => {
    const timer = setTimeout(() => setQuery(typed.trim()), DEBOUNCE_MS)

    return () => clearTimeout(timer)
  }, [typed])

  return (
    <div className="flex flex-col gap-6">
      <div className="relative">
        <SearchIcon
          className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-faint-foreground"
          aria-hidden="true"
        />
        <Input
          type="search"
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          placeholder="Cari apa pun yang pernah kamu simpan"
          aria-label="Cari memori"
          className="h-14 pl-12 text-body-lg"
          autoFocus
        />
      </div>

      {!query ? (
        <Empty>
          <EmptyHeader>
            <Mascot
              pose="chatting"
              size={140}
              decorative
              className="h-28 w-auto"
            />
            <EmptyTitle>Cari yang kamu titipkan</EmptyTitle>
            <EmptyDescription>
              Isi dokumen, catatan, dan apa pun yang Satsy simpan dari obrolan
              kalian. Coba: {EXAMPLES.join(", ")}.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : isError ? (
        <p className="text-body text-destructive-text">
          Pencariannya lagi bermasalah. Coba lagi sebentar.
        </p>
      ) : isFetching && !data ? (
        <ul className="flex flex-col gap-3" aria-busy="true">
          {[0, 1, 2].map((row) => (
            <li key={row}>
              <Skeleton className="rounded-card h-24 w-full" />
            </li>
          ))}
        </ul>
      ) : !data || data.hits.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <Mascot
              pose="confused"
              size={140}
              decorative
              className="h-28 w-auto"
            />
            <EmptyTitle>Nggak ada yang cocok</EmptyTitle>
            <EmptyDescription>
              Coba kata lain, atau sebutkan sesuatu yang ada di dalam isinya —
              nomor, nama, tanggal.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <>
          <p className="text-caption text-muted-foreground" aria-live="polite">
            {data.hits.length} hasil untuk “{data.query}”
          </p>
          <ul className="flex flex-col gap-3">
            {data.hits.map((hit) => (
              <MemoryHit key={hit.id} hit={hit} />
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
