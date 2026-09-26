"use client"

import { useDraggable } from "@dnd-kit/core"
import { cn } from "cn"
import {
  DownloadIcon,
  Share2Icon,
  FolderInputIcon,
  Link2Icon,
  Link2OffIcon,
  MoreVerticalIcon,
  PencilIcon,
  Trash2Icon,
} from "lucide-react"

import { useI18n } from "@/components/locale-provider"
import { FileThumbnail } from "@/components/dashboard/file-thumbnail"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Checkbox } from "@/components/ui/checkbox"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useDownloadAttachment } from "@/hooks/use-attachments"
import { copyToClipboard } from "@/hooks/use-attachments"
import { toast } from "sonner"
import type { Attachment } from "@/lib/api/types"
import { extensionOf } from "@/lib/file-icons"
import { formatBytes, formatDate, formatDuration } from "@/lib/format"
import { kindLabel, wasRefused, type FileViewMode } from "@/lib/files"
import { REFUSAL_REASONS } from "@/lib/refusals"

export interface FileActions {
  onRename: (file: Attachment) => void
  onMove: (file: Attachment) => void
  onShare: (file: Attachment) => void
  onUnshare: (file: Attachment) => void
  onTrash: (file: Attachment) => void
}

export function FileRow({
  file,
  view,
  selected,
  onSelect,
  actions,
}: {
  file: Attachment
  view: FileViewMode
  selected: boolean
  onSelect: (id: string, selected: boolean) => void
  actions: FileActions
}) {
  const { locale, t } = useI18n()
  const download = useDownloadAttachment()
  const { setNodeRef, attributes, listeners, isDragging } = useDraggable({
    id: `file:${file.id}`,
    data: { type: "file", id: file.id },
  })
  const extension = extensionOf(file.filename)
  const meta = [
    extension ? extension.toUpperCase() : kindLabel(file.kind, locale),
    file.durationSeconds
      ? formatDuration(file.durationSeconds, locale)
      : file.sizeBytes
        ? formatBytes(file.sizeBytes)
        : null,
    formatDate(file.createdAt, undefined, locale),
  ]
    .filter(Boolean)
    .join(" · ")

  if (view === "grid") {
    return (
      <li
        className={cn(
          "flex min-w-0 flex-col rounded-xl border border-border bg-card p-3 shadow-card",
          selected && "border-primary bg-secondary/40",
          isDragging && "opacity-40"
        )}
      >
        <div className="mb-2 flex items-center justify-between gap-2">
          <Checkbox
            checked={selected}
            onChange={(event) => onSelect(file.id, event.target.checked)}
            aria-label={t(`Pilih ${file.filename}`, `Select ${file.filename}`)}
          />
          <FileActionMenu file={file} actions={actions} />
        </div>
        <div
          ref={setNodeRef}
          className="flex min-w-0 flex-1 cursor-grab flex-col rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing"
          aria-label={t(
            `${file.filename}, tarik untuk memindahkan`,
            `${file.filename}, drag to move`
          )}
          {...attributes}
          {...listeners}
        >
          <FileThumbnail file={file} className="h-32 w-full rounded-lg" />
          <p
            className="mt-2 truncate text-sm font-medium text-foreground"
            title={file.filename}
          >
            {file.filename}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {formatDate(file.createdAt, undefined, locale)} ·{" "}
            {formatBytes(file.sizeBytes)}
          </p>
          {file.description || file.excerpt ? (
            <p className="mt-2 line-clamp-2 min-h-9 text-xs text-foreground">
              {file.description || file.excerpt}
              {!file.description && file.truncated ? "…" : ""}
            </p>
          ) : (
            <div className="min-h-9" />
          )}
          {wasRefused(file) && (
            <p className="mt-2 line-clamp-2 text-xs text-destructive-text">
              {REFUSAL_REASONS[locale === "en-US" ? "en-US" : "id-ID"][
                file.extractionError ?? ""
              ] ??
                t(
                  "Isinya nggak berhasil dibaca",
                  "The content could not be read"
                )}
            </p>
          )}
          <div className="mt-auto flex min-h-8 flex-wrap items-end gap-1 pt-2">
            {file.detectedType && (
              <Badge variant="light" className="capitalize">
                {file.detectedType.replaceAll("_", " ")}
              </Badge>
            )}
            {file.shareUrl && (
              <Badge variant="light">{t("Dibagikan", "Shared")}</Badge>
            )}
          </div>
        </div>
        <div className="mt-2 grid grid-cols-3 gap-2 border-t border-border pt-2">
          <Button
            variant="outlined"
            size="sm"
            iconOnly
            className="w-full"
            disabled={!file.downloadable || download.isPending}
            onClick={() => download.mutate(file.id)}
            aria-label={t(
              `Unduh ${file.filename}`,
              `Download ${file.filename}`
            )}
          >
            <DownloadIcon />
          </Button>
          <Button
            variant="outlined"
            size="sm"
            iconOnly
            className="w-full"
            disabled={!file.downloadable}
            onClick={() => actions.onShare(file)}
            aria-label={t(`Bagikan ${file.filename}`, `Share ${file.filename}`)}
          >
            <Share2Icon />
          </Button>
          <Button
            variant="outlined"
            size="sm"
            iconOnly
            className="w-full"
            disabled={!file.downloadable}
            onClick={() => {
              if (!file.shareUrl) return actions.onShare(file)
              void copyToClipboard(file.shareUrl)
                .then(() => toast.success(t("Tautan disalin", "Link copied")))
                .catch(() =>
                  toast.error(t("Tautan gagal disalin", "Could not copy link"))
                )
            }}
            aria-label={t(
              `Salin tautan ${file.filename}`,
              `Copy link to ${file.filename}`
            )}
          >
            <Link2Icon />
          </Button>
        </div>
      </li>
    )
  }

  return (
    <li
      className={cn(
        "rounded-card flex flex-col gap-3 border border-border bg-card p-4",
        selected ? "border-primary bg-secondary/40" : "shadow-card",
        isDragging && "opacity-40"
      )}
    >
      <div className="flex items-center gap-3">
        <Checkbox
          checked={selected}
          onChange={(event) => onSelect(file.id, event.target.checked)}
          aria-label={t(`Pilih ${file.filename}`, `Select ${file.filename}`)}
        />

        {/*
          Seluruh badan baris jadi tuas tariknya, bukan ikonnya saja: sasaran
          sebesar ikon membuat orang mengira baris ini memang tidak bisa
          ditarik. Kotak centang, unduh, dan menu sengaja di luar tuas supaya
          menekannya tidak pernah berubah jadi seretan.
        */}
        <div
          ref={setNodeRef}
          className="flex min-w-0 flex-1 cursor-grab items-center gap-3 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing"
          aria-label={t(
            `${file.filename}, tarik untuk memindahkan`,
            `${file.filename}, drag to move`
          )}
          {...attributes}
          {...listeners}
        >
          <FileThumbnail file={file} />
          <div className="flex min-w-0 flex-col">
            <p className="truncate text-label text-foreground">
              {file.filename}
            </p>
            <p className="text-caption text-muted-foreground">{meta}</p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {file.downloadable ? (
            <Button
              variant="outlined"
              size="sm"
              onClick={() => download.mutate(file.id)}
              loading={download.isPending && download.variables === file.id}
              leftIcon={<DownloadIcon className="size-4" />}
            >
              <span className="sr-only sm:not-sr-only">
                {t("Unduh", "Download")}
              </span>
            </Button>
          ) : null}

          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="text"
                  iconOnly
                  className="size-11"
                  aria-label={t(
                    `Aksi untuk ${file.filename}`,
                    `Actions for ${file.filename}`
                  )}
                />
              }
            >
              <MoreVerticalIcon />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuItem onClick={() => actions.onRename(file)}>
                <PencilIcon />
                {t("Ganti nama", "Rename")}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => actions.onMove(file)}>
                <FolderInputIcon />
                {t("Pindahkan", "Move")}
              </DropdownMenuItem>
              {file.downloadable ? (
                <DropdownMenuItem onClick={() => actions.onShare(file)}>
                  <Link2Icon />
                  {file.shareUrl
                    ? t("Salin tautan lagi", "Copy link again")
                    : t("Salin tautan", "Copy link")}
                </DropdownMenuItem>
              ) : null}
              {file.shareUrl ? (
                <DropdownMenuItem onClick={() => actions.onUnshare(file)}>
                  <Link2OffIcon />
                  {t("Cabut tautan", "Revoke link")}
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="destructive"
                onClick={() => actions.onTrash(file)}
              >
                <Trash2Icon />
                {t("Buang ke sampah", "Move to trash")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {file.description ? (
        <p className="text-body text-pretty text-foreground">
          {file.description}
        </p>
      ) : null}

      {file.excerpt ? (
        // Bagian yang bikin ini bukan sekadar daftar berkas: yang tersimpan
        // bukan filenya, tapi apa yang Satsy dengar dan baca di dalamnya.
        <blockquote className="border-l-2 border-border-strong pl-3 text-body text-pretty text-muted-foreground">
          {file.excerpt}
          {file.truncated ? "…" : ""}
        </blockquote>
      ) : null}

      {wasRefused(file) ? (
        <p className="text-caption text-destructive-text">
          {REFUSAL_REASONS[locale === "en-US" ? "en-US" : "id-ID"][
            file.extractionError ?? ""
          ] ??
            t("Isinya nggak berhasil dibaca", "The content could not be read")}
          {t(". Filenya tetap tersimpan.", ". The file is still stored.")}
        </p>
      ) : null}

      {file.url ? (
        <a
          href={file.url}
          target="_blank"
          rel="noopener noreferrer"
          className="truncate text-caption text-primary-text underline underline-offset-4"
        >
          {file.url}
        </a>
      ) : null}

      {file.shareUrl ? (
        <p className="flex items-center gap-1.5 text-caption text-primary-text">
          <Link2Icon className="size-3.5" aria-hidden="true" />
          {t("Bisa dibuka lewat tautan", "Anyone with the link can open it")}
        </p>
      ) : null}
    </li>
  )
}

function FileActionMenu({
  file,
  actions,
}: {
  file: Attachment
  actions: FileActions
}) {
  const { t } = useI18n()

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="text"
            iconOnly
            className="size-9"
            aria-label={t(
              `Aksi untuk ${file.filename}`,
              `Actions for ${file.filename}`
            )}
          />
        }
      >
        <MoreVerticalIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuItem onClick={() => actions.onRename(file)}>
          <PencilIcon />
          {t("Ganti nama", "Rename")}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => actions.onMove(file)}>
          <FolderInputIcon />
          {t("Pindahkan", "Move")}
        </DropdownMenuItem>
        {file.downloadable ? (
          <DropdownMenuItem onClick={() => actions.onShare(file)}>
            <Link2Icon />
            {file.shareUrl
              ? t("Salin tautan lagi", "Copy link again")
              : t("Salin tautan", "Copy link")}
          </DropdownMenuItem>
        ) : null}
        {file.shareUrl ? (
          <DropdownMenuItem onClick={() => actions.onUnshare(file)}>
            <Link2OffIcon />
            {t("Cabut tautan", "Revoke link")}
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant="destructive"
          onClick={() => actions.onTrash(file)}
        >
          <Trash2Icon />
          {t("Buang ke sampah", "Move to trash")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
