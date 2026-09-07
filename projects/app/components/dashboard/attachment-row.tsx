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
import { useI18n } from "@/components/locale-provider"

const ICONS: Record<AttachmentKind, typeof MicIcon> = {
  audio: MicIcon,
  image: ImageIcon,
  document: FileTextIcon,
  link: LinkIcon,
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
  const { locale, t } = useI18n()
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
              attachment.kind === "audio"
                ? "Voice note"
                : attachment.kind === "image"
                  ? t("Foto", "Photo")
                  : attachment.kind === "document"
                    ? t("Dokumen", "Document")
                    : t("Tautan", "Link"),
              attachment.durationSeconds
                ? formatDuration(attachment.durationSeconds, locale)
                : attachment.sizeBytes
                  ? formatBytes(attachment.sizeBytes)
                  : null,
              formatDate(attachment.createdAt, undefined, locale),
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
            {locale === "en-US"
              ? ((
                  {
                    too_long: "Too long to read",
                    too_large: "The file is too large",
                    quota: "This month’s quota is exhausted",
                    unsupported: "This format is not supported",
                    unavailable: "The reading service is unavailable",
                    empty: "No readable content was found",
                  } as Record<string, string>
                )[attachment.extractionError ?? ""] ??
                "The content could not be read")
              : (REFUSALS[attachment.extractionError ?? ""] ??
                "Isinya nggak berhasil dibaca")}
            {t(". Filenya tetap tersimpan.", ". The file is still stored.")}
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
          {t("Unduh", "Download")}
        </Button>
      ) : null}
    </li>
  )
}
