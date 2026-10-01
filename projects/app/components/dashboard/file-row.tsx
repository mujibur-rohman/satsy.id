"use client"

import { useRef } from "react"
import { useDraggable } from "@dnd-kit/core"
import { cn } from "cn"
import { toast } from "sonner"
import {
  DownloadIcon,
  EyeIcon,
  Share2Icon,
  FolderInputIcon,
  FolderOpenIcon,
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useDownloadAttachment } from "@/hooks/use-attachments"
import { attachmentsApi } from "@/lib/api/attachments"
import { messageForUser } from "@/lib/api/error"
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
  onOpenFolder: (file: Attachment) => void
}

function previewFile(file: Attachment) {
  if (file.url) {
    window.open(file.url, "_blank", "noopener,noreferrer")
    return
  }
  if (!file.downloadable) return
  const tab = window.open("about:blank", "_blank")
  if (tab) tab.opener = null
  void attachmentsApi.downloadUrl(file.id).then(
    ({ url }) => {
      if (tab) tab.location.href = url
      else window.open(url, "_blank", "noopener,noreferrer")
    },
    (error) => {
      tab?.close()
      toast.error(messageForUser(error))
    }
  )
}

export function FileRow({
  file,
  view,
  selected,
  selecting,
  location,
  onSelect,
  actions,
}: {
  file: Attachment
  view: FileViewMode
  selected: boolean
  selecting: boolean
  location: string | null
  onSelect: (id: string, additive: boolean) => void
  actions: FileActions
}) {
  const { locale, t } = useI18n()
  const pressTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const longPressed = useRef(false)
  const pressPoint = useRef({ x: 0, y: 0 })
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

  function clearPress() {
    if (pressTimer.current) clearTimeout(pressTimer.current)
    pressTimer.current = null
  }

  const interaction = {
    ...attributes,
    ...listeners,
    onPointerDown: (event: React.PointerEvent<HTMLDivElement>) => {
      listeners?.onPointerDown?.(event)
      if (event.pointerType !== "touch") return
      pressPoint.current = { x: event.clientX, y: event.clientY }
      clearPress()
      pressTimer.current = setTimeout(() => {
        longPressed.current = true
        onSelect(file.id, true)
      }, 500)
    },
    onPointerMove: (event: React.PointerEvent<HTMLDivElement>) => {
      if (
        Math.hypot(
          event.clientX - pressPoint.current.x,
          event.clientY - pressPoint.current.y
        ) > 10
      )
        clearPress()
    },
    onPointerUp: () => {
      clearPress()
      if (longPressed.current)
        setTimeout(() => {
          longPressed.current = false
        }, 500)
    },
    onPointerCancel: clearPress,
    onContextMenu: (event: React.MouseEvent) => event.preventDefault(),
    onClick: (event: React.MouseEvent) => {
      if (longPressed.current) {
        longPressed.current = false
        return
      }
      if (event.detail > 1) return
      onSelect(file.id, selecting || event.ctrlKey || event.metaKey)
    },
    onDoubleClick: () => previewFile(file),
    onKeyDown: (event: React.KeyboardEvent) => {
      if (event.key === " " || event.key === "Enter") {
        event.preventDefault()
        onSelect(file.id, selecting || event.ctrlKey || event.metaKey)
      }
    },
    tabIndex: 0,
  }

  if (view === "grid") {
    return (
      <li
        className={cn(
          "flex min-w-0 flex-col rounded-xl border border-border bg-card p-3 shadow-card",
          selected && "border-primary bg-secondary/40",
          isDragging && "opacity-40"
        )}
      >
        <div className="mb-2 flex items-center justify-end gap-2">
          <FileActionMenu file={file} actions={actions} />
        </div>
        <div
          ref={setNodeRef}
          className="flex min-w-0 flex-1 cursor-grab flex-col rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing"
          aria-label={t(
            `${file.filename}, klik untuk memilih, klik dua kali untuk pratinjau, tarik untuk memindahkan`,
            `${file.filename}, click to select, double-click to preview, drag to move`
          )}
          {...interaction}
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
          {location ? (
            <p
              className="mt-2 flex min-w-0 items-center gap-1 text-xs text-muted-foreground"
              title={location}
            >
              <FolderOpenIcon
                className="size-3.5 shrink-0"
                aria-hidden="true"
              />
              <span className="truncate">{location}</span>
            </p>
          ) : null}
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
            {file.shareUrl && (
              <Badge variant="light" color="info">
                {t("Dibagikan", "Shared")}
              </Badge>
            )}
          </div>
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
        <div
          ref={setNodeRef}
          className="flex min-w-0 flex-1 cursor-grab items-center gap-3 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing"
          aria-label={t(
            `${file.filename}, klik untuk memilih, klik dua kali untuk pratinjau, tarik untuk memindahkan`,
            `${file.filename}, click to select, double-click to preview, drag to move`
          )}
          {...interaction}
        >
          <FileThumbnail file={file} />
          <div className="flex min-w-0 flex-col">
            <p className="truncate text-label text-foreground">
              {file.filename}
            </p>
            <p className="text-caption text-muted-foreground">{meta}</p>
            {location ? (
              <p className="flex min-w-0 items-center gap-1 truncate text-caption text-muted-foreground">
                <FolderOpenIcon
                  className="size-3.5 shrink-0"
                  aria-hidden="true"
                />
                <span className="truncate">{location}</span>
              </p>
            ) : null}
          </div>
        </div>

        <FileActionMenu file={file} actions={actions} />
      </div>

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
  const download = useDownloadAttachment()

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
        {(file.downloadable || file.url) && (
          <DropdownMenuItem onClick={() => previewFile(file)}>
            <EyeIcon />
            {t("Pratinjau", "Preview")}
          </DropdownMenuItem>
        )}
        {file.downloadable && (
          <DropdownMenuItem
            onClick={() => download.mutate(file.id)}
            disabled={download.isPending}
          >
            <DownloadIcon />
            {t("Unduh", "Download")}
          </DropdownMenuItem>
        )}
        {file.folderId ? (
          <DropdownMenuItem onClick={() => actions.onOpenFolder(file)}>
            <FolderOpenIcon />
            {t("Buka folder", "Open folder")}
          </DropdownMenuItem>
        ) : null}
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
            <Share2Icon />
            {t("Bagikan", "Share")}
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
