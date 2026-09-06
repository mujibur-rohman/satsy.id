"use client"

import { useState } from "react"

import { AttachmentRow } from "@/components/dashboard/attachment-row"
import { Mascot } from "@/components/mascot"
import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty"
import { Skeleton } from "@/components/ui/skeleton"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useAttachments } from "@/hooks/use-attachments"
import type { AttachmentKind, AttachmentSort } from "@/lib/api/types"

const PAGE = 30

const FILTERS: { value: AttachmentKind | "all"; label: string }[] = [
  { value: "all", label: "Semua" },
  { value: "audio", label: "Suara" },
  { value: "image", label: "Foto" },
  { value: "document", label: "Dokumen" },
  { value: "link", label: "Tautan" },
]

const SORTS: { value: AttachmentSort; label: string }[] = [
  { value: "newest", label: "Terbaru" },
  { value: "oldest", label: "Terlama" },
  { value: "largest", label: "Terbesar" },
]

export function AttachmentList() {
  const [kind, setKind] = useState<AttachmentKind | "all">("all")
  const [sort, setSort] = useState<AttachmentSort>("newest")
  const [limit, setLimit] = useState(PAGE)
  const query = {
    ...(kind === "all" ? {} : { kind }),
    sort,
    limit,
  }
  const { data, isPending, isError } = useAttachments(query)

  const change = <T,>(next: T, set: (value: T) => void) => {
    set(next)
    setLimit(PAGE)
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <ToggleGroup
          value={[kind]}
          onValueChange={(value) =>
            change((value[0] as AttachmentKind | "all") ?? "all", setKind)
          }
          aria-label="Saring berdasarkan jenis"
        >
          {FILTERS.map((filter) => (
            <ToggleGroupItem key={filter.value} value={filter.value}>
              {filter.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>

        <ToggleGroup
          value={[sort]}
          onValueChange={(value) =>
            change((value[0] as AttachmentSort) ?? "newest", setSort)
          }
          aria-label="Urutkan"
        >
          {SORTS.map((option) => (
            <ToggleGroupItem key={option.value} value={option.value}>
              {option.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>

      {isPending ? (
        <ul className="flex flex-col gap-3" aria-busy="true">
          {[0, 1, 2].map((row) => (
            <li key={row}>
              <Skeleton className="rounded-card h-28 w-full" />
            </li>
          ))}
        </ul>
      ) : isError ? (
        <p className="text-body text-destructive-text">
          Daftar file belum bisa diambil. Muat ulang halaman ini.
        </p>
      ) : data.attachments.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <Mascot
              pose="documents"
              size={140}
              decorative
              className="h-28 w-auto"
            />
            <EmptyTitle>Belum ada yang dikirim</EmptyTitle>
            <EmptyDescription>
              Kirim voice note, foto struk, atau PDF ke Satsy lewat chat. Semua
              yang dia dengar dan baca muncul di sini.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <>
          <ul className="flex flex-col gap-3">
            {data.attachments.map((attachment) => (
              <AttachmentRow key={attachment.id} attachment={attachment} />
            ))}
          </ul>

          <div className="flex flex-col items-center gap-3">
            <p className="text-caption text-muted-foreground">
              {data.attachments.length} dari {data.total} file
            </p>
            {data.attachments.length < data.total ? (
              <Button
                variant="outline"
                onClick={() => setLimit((current) => current + PAGE)}
              >
                Muat lebih banyak
              </Button>
            ) : null}
          </div>
        </>
      )}
    </div>
  )
}
