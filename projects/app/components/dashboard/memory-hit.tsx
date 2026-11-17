"use client"

import { FileTextIcon, LightbulbIcon, ListTodoIcon } from "lucide-react"

import { Badge } from "@/components/mantine/primitives"
import type { MemoryHit as Hit, MemoryKind } from "@/lib/api/types"
import { formatDate } from "@/lib/format"
import { useI18n } from "@/components/locale-provider"

const KIND_LABELS: Record<MemoryKind, string> = {
  fact: "Fakta",
  preference: "Preferensi",
  document_chunk: "Dokumen",
  event_log: "Catatan kejadian",
  note: "Catatan",
}

const ICONS: Record<MemoryKind, typeof LightbulbIcon> = {
  fact: LightbulbIcon,
  preference: LightbulbIcon,
  document_chunk: FileTextIcon,
  event_log: ListTodoIcon,
  note: LightbulbIcon,
}

/** Potongan dokumen disimpan dengan penanda sumber di baris pertamanya. */
const SOURCE_PATTERN = /^\[([^\]]+)\]\n?/u

export function MemoryHit({ hit }: { hit: Hit }) {
  const { locale } = useI18n()
  const source = SOURCE_PATTERN.exec(hit.content)?.[1]
  const content = hit.content.replace(SOURCE_PATTERN, "").trim()
  const Icon = ICONS[hit.kind]

  return (
    <li className="rounded-card flex flex-col gap-3 border border-border bg-card p-4 shadow-card sm:p-5">
      <p className="text-body text-pretty text-foreground">{content}</p>

      <div className="flex flex-wrap items-center gap-2 text-caption text-muted-foreground">
        <Badge variant="light" className="gap-1">
          <Icon className="size-3.5" aria-hidden="true" />
          {locale === "en-US"
            ? (
                {
                  fact: "Fact",
                  preference: "Preference",
                  document_chunk: "Document",
                  event_log: "Event log",
                  note: "Note",
                } as Record<MemoryKind, string>
              )[hit.kind]
            : KIND_LABELS[hit.kind]}
        </Badge>
        {source ? (
          // F06 §6: jawaban tentang dokumen harus bisa menyebut sumbernya, jadi
          // potongannya membawa nama berkas dan posisinya ke mana pun ia muncul.
          <span className="truncate">{source}</span>
        ) : null}
        <span aria-hidden="true">·</span>
        <span>{formatDate(hit.createdAt, undefined, locale)}</span>
      </div>
    </li>
  )
}
