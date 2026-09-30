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
import { useI18n } from "@/components/locale-provider"

/** Cukup untuk menyelesaikan satu kata, tidak cukup untuk terasa lambat. */
const DEBOUNCE_MS = 300

const EXAMPLES = ["nomor invoice", "password wifi kantor", "jatuh tempo vendor"]

export function MemorySearch({ initialQuery = "" }: { initialQuery?: string }) {
  const { t } = useI18n()
  const [typed, setTyped] = useState(initialQuery)
  const [query, setQuery] = useState(initialQuery)
  const { data, isFetching, isError } = useMemorySearch(query)
  const term = typed.trim()
  const currentData = query === term ? data : undefined
  const searching = Boolean(term && (query !== term || isFetching))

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
          placeholder={t(
            "Cari apa pun yang pernah kamu simpan",
            "Search anything you have saved"
          )}
          aria-label={t("Cari memori", "Search memory")}
          className="h-14 pl-12 text-body-lg"
          autoFocus
        />
      </div>

      {!term ? (
        <Empty>
          <EmptyHeader>
            <Mascot
              pose="chatting"
              size={140}
              decorative
              className="h-28 w-auto"
            />
            <EmptyTitle>
              {t("Cari yang kamu titipkan", "Find what you entrusted to Satsy")}
            </EmptyTitle>
            <EmptyDescription>
              {t(
                `Isi dokumen, catatan, dan apa pun yang Satsy simpan dari obrolan kalian. Coba: ${EXAMPLES.join(", ")}.`,
                "Documents, notes, and anything Satsy kept from your chats. Try: invoice number, office Wi-Fi password, vendor due date."
              )}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : !searching && isError ? (
        <p className="text-body text-destructive-text">
          {t(
            "Pencariannya lagi bermasalah. Coba lagi sebentar.",
            "Search is having trouble. Try again shortly."
          )}
        </p>
      ) : searching ? (
        <ul className="flex flex-col gap-3" aria-busy="true">
          {[0, 1, 2].map((row) => (
            <li key={row}>
              <Skeleton className="rounded-card h-24 w-full" />
            </li>
          ))}
        </ul>
      ) : !currentData || currentData.hits.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <Mascot
              pose="confused"
              size={140}
              decorative
              className="h-28 w-auto"
            />
            <EmptyTitle>{t("Nggak ada yang cocok", "No matches")}</EmptyTitle>
            <EmptyDescription>
              {t(
                "Coba kata lain, atau sebutkan sesuatu yang ada di dalam isinya — nomor, nama, tanggal.",
                "Try another term, or mention something inside it — a number, name, or date."
              )}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <>
          <p className="text-caption text-muted-foreground" aria-live="polite">
            {t(
              `${currentData.hits.length} hasil untuk “${currentData.query}”`,
              `${currentData.hits.length} results for “${currentData.query}”`
            )}
          </p>
          <ul className="flex flex-col gap-3">
            {currentData.hits.map((hit) => (
              <MemoryHit key={hit.id} hit={hit} />
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
