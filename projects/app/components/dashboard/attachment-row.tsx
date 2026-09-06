"use client"

import {
  DownloadIcon,
  FileTextIcon,
  ImageIcon,
  LinkIcon,
  MicIcon,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { useDownloadAttachment } from "@/hooks/use-attachments"
import type { Attachment, AttachmentKind } from "@/lib/api/types"
import { formatBytes, formatDate, formatDuration } from "@/lib/format"

const ICONS: Record<AttachmentKind, typeof MicIcon> = {
  audio: MicIcon,
  image: ImageIcon,
  document: FileTextIcon,
  link: LinkIcon,
}

const KIND_LABELS: Record<AttachmentKind, string> = {
  audio: "Voice note",
  image: "Foto",
  document: "Dokumen",
  link: "Tautan",
}

/** Alasan penolakan disimpan sebagai kode di API; kalimatnya hidup di sini. */
const REFUSALS: Record<string, string> = {
  too_long: "Kepanjangan buat dibaca",
  too_large: "Ukurannya kegedean",
  quota: "Kuota bulan itu sudah habis",
  unsupported: "Formatnya belum bisa dibaca",
  unavailable: "Layanan bacanya lagi mati",
  empty: "Nggak ada yang kebaca di dalamnya",
}

export function AttachmentRow({ attachment }: { attachment: Attachment }) {
  const download = useDownloadAttachment()
  const Icon = ICONS[attachment.kind]
  const refused = attachment.extractionStatus !== "done"

  return (
    <li className="rounded-card flex flex-col gap-3 border border-border bg-card p-4 shadow-card sm:flex-row sm:items-start sm:gap-4 sm:p-5">
      <span
        className="flex size-10 shrink-0 items-center justify-center rounded-full bg-secondary text-primary-text"
        aria-hidden="true"
      >
        <Icon className="size-5" />
      </span>

      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-col gap-1">
          <p className="truncate text-label text-foreground">
            {attachment.filename}
          </p>
          <p className="text-caption text-muted-foreground">
            {[
              KIND_LABELS[attachment.kind],
              attachment.durationSeconds
                ? formatDuration(attachment.durationSeconds)
                : attachment.sizeBytes
                  ? formatBytes(attachment.sizeBytes)
                  : null,
              formatDate(attachment.createdAt),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>

        {attachment.excerpt ? (
          // Bagian yang bikin ini bukan sekadar daftar berkas: yang tersimpan
          // bukan filenya, tapi apa yang Satsy dengar dan baca di dalamnya.
          <blockquote className="border-l-2 border-border-strong pl-3 text-body text-pretty text-muted-foreground">
            {attachment.excerpt}
            {attachment.truncated ? "…" : ""}
          </blockquote>
        ) : null}

        {refused ? (
          <p className="text-caption text-destructive-text">
            {REFUSALS[attachment.extractionError ?? ""] ??
              "Isinya nggak berhasil dibaca"}
            . Filenya tetap tersimpan.
          </p>
        ) : null}

        {attachment.url ? (
          <a
            href={attachment.url}
            target="_blank"
            rel="noopener noreferrer"
            className="truncate text-caption text-primary-text underline underline-offset-4"
          >
            {attachment.url}
          </a>
        ) : null}
      </div>

      {attachment.downloadable ? (
        <Button
          variant="outline"
          size="sm"
          className="shrink-0 self-start"
          onClick={() => download.mutate(attachment.id)}
          disabled={download.isPending}
        >
          {download.isPending && download.variables === attachment.id ? (
            <Spinner />
          ) : (
            <DownloadIcon />
          )}
          Unduh
        </Button>
      ) : null}
    </li>
  )
}
