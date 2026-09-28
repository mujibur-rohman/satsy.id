"use client"

import { MoreVerticalIcon } from "lucide-react"
import { useI18n } from "@/components/locale-provider"
import { Badge } from "@/components/ui/badge"
import { FileThumbnail } from "@/components/dashboard/file-thumbnail"
import type { Attachment, Folder } from "@/lib/api/types"
import { formatBytes, formatDate } from "@/lib/format"
import {
  FOLDER_ICONS,
  folderIconKey,
  folderName,
  type FileViewMode,
} from "@/lib/files"

export type Dragging = { type: "file" | "folder"; id: string }

/** Keep the moving preview the same shape and content as its source tile. */
export function DragGhost({
  dragging,
  folders,
  files,
  count,
  selectedFiles,
  view,
}: {
  dragging: Dragging
  folders: Folder[]
  files: Attachment[]
  count: number
  selectedFiles: Attachment[]
  view: FileViewMode
}) {
  const { locale, t } = useI18n()
  const folder = folders.find((entry) => entry.id === dragging.id)
  const file = files.find((entry) => entry.id === dragging.id)
  if (dragging.type === "folder" && folder) {
    const Icon = FOLDER_ICONS[folderIconKey(folder)]
    return (
      <div className="flex min-h-20 w-64 items-center gap-3 rounded-lg border border-primary bg-card p-3 shadow-modal">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <Icon className="size-5" />
        </span>
        <span className="min-w-0 flex-1 truncate text-label text-foreground">
          {folderName(folder, locale)}
        </span>
      </div>
    )
  }
  if (!file) return null

  const preview =
    view === "grid" ? (
      <div className="relative flex w-64 flex-col rounded-xl border border-primary bg-card p-3 shadow-modal">
        <div className="mb-2 flex justify-end text-muted-foreground">
          <MoreVerticalIcon className="size-5" />
        </div>
        <FileThumbnail file={file} className="h-32 w-full rounded-lg" />
        <p className="mt-2 truncate text-sm font-medium text-foreground">
          {file.filename}
        </p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {formatDate(file.createdAt, undefined, locale)} ·{" "}
          {formatBytes(file.sizeBytes)}
        </p>
        <div className="mt-auto flex min-h-8 items-end pt-2">
          {file.shareUrl && (
            <Badge variant="light" color="info">
              {t("Dibagikan", "Shared")}
            </Badge>
          )}
        </div>
        {count > 1 && (
          <span className="absolute -top-2 -right-2 flex size-7 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
            {count}
          </span>
        )}
      </div>
    ) : (
      <div className="rounded-card relative flex w-80 max-w-[calc(100vw-2rem)] items-center gap-3 border border-primary bg-card p-4 shadow-modal">
        <FileThumbnail file={file} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-label text-foreground">{file.filename}</p>
          <p className="truncate text-caption text-muted-foreground">
            {formatDate(file.createdAt, undefined, locale)} ·{" "}
            {formatBytes(file.sizeBytes)}
          </p>
        </div>
        <MoreVerticalIcon className="size-5 shrink-0 text-muted-foreground" />
        {count > 1 && (
          <span className="absolute -top-2 -right-2 flex size-7 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
            {count}
          </span>
        )}
      </div>
    )

  if (count < 2) return preview
  return (
    <div
      className="relative pt-2 pr-2 pb-2"
      aria-label={t(`${count} file dipindahkan`, `${count} files moving`)}
    >
      {selectedFiles.length > 2 && (
        <div className="absolute inset-x-0 top-4 bottom-0 translate-x-2 rounded-xl border border-border bg-card shadow-card" />
      )}
      <div className="absolute inset-x-0 top-2 bottom-2 translate-x-1 rounded-xl border border-border bg-card shadow-card" />
      {preview}
    </div>
  )
}
