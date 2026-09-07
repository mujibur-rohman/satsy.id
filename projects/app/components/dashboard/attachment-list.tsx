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
import { useI18n } from "@/components/locale-provider"

const PAGE = 30

const FILTERS: { value: AttachmentKind | "all"; label: [string, string] }[] = [
  { value: "all", label: ["Semua", "All"] },
  { value: "audio", label: ["Suara", "Audio"] },
  { value: "image", label: ["Foto", "Photos"] },
  { value: "document", label: ["Dokumen", "Documents"] },
  { value: "link", label: ["Tautan", "Links"] },
]

const SORTS: { value: AttachmentSort; label: [string, string] }[] = [
  { value: "newest", label: ["Terbaru", "Newest"] },
  { value: "oldest", label: ["Terlama", "Oldest"] },
  { value: "largest", label: ["Terbesar", "Largest"] },
]

export function AttachmentList() {
  const { t } = useI18n()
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
          aria-label={t("Saring berdasarkan jenis", "Filter by type")}
        >
          {FILTERS.map((filter) => (
            <ToggleGroupItem key={filter.value} value={filter.value}>
              {t(...filter.label)}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>

        <ToggleGroup
          value={[sort]}
          onValueChange={(value) =>
            change((value[0] as AttachmentSort) ?? "newest", setSort)
          }
          aria-label={t("Urutkan", "Sort")}
        >
          {SORTS.map((option) => (
            <ToggleGroupItem key={option.value} value={option.value}>
              {t(...option.label)}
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
          {t(
            "Daftar file belum bisa diambil. Muat ulang halaman ini.",
            "Files could not be loaded. Reload this page."
          )}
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
            <EmptyTitle>
              {t("Belum ada yang dikirim", "Nothing sent yet")}
            </EmptyTitle>
            <EmptyDescription>
              {t(
                "Kirim voice note, foto struk, atau PDF ke Satsy lewat chat. Semua yang dia dengar dan baca muncul di sini.",
                "Send Satsy a voice note, receipt photo, or PDF in chat. Everything it hears and reads appears here."
              )}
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
              {t(
                `${data.attachments.length} dari ${data.total} file`,
                `${data.attachments.length} of ${data.total} files`
              )}
            </p>
            {data.attachments.length < data.total ? (
              <Button
                variant="outline"
                onClick={() => setLimit((current) => current + PAGE)}
              >
                {t("Muat lebih banyak", "Load more")}
              </Button>
            ) : null}
          </div>
        </>
      )}
    </div>
  )
}
