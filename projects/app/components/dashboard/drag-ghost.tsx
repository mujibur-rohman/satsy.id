"use client"

import { cn } from "cn"

import { useI18n } from "@/components/locale-provider"
import { Badge } from "@/components/ui/badge"
import type { Attachment, Folder } from "@/lib/api/types"
import { FILE_ICONS, iconKeyFor } from "@/lib/file-icons"
import {
  FOLDER_ICONS,
  folderIconKey,
  folderName,
  type FileViewMode,
} from "@/lib/files"

export type Dragging = { type: "file" | "folder"; id: string }

/**
 * Yang menempel di kursor selama menyeret.
 *
 * Tanpa ini, menyeret cuma membuat baris aslinya meredup dan tidak ada yang
 * bergerak — yang terbaca sebagai "tarik-lepasnya nggak jalan", bukan sebagai
 * seretan yang sedang berlangsung.
 */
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
  const { locale } = useI18n()
  const folder = folders.find((entry) => entry.id === dragging.id)
  const file = files.find((entry) => entry.id === dragging.id)
  const Icon = file
    ? FILE_ICONS[iconKeyFor(file)]
    : folder
      ? FOLDER_ICONS[folderIconKey(folder)]
      : FOLDER_ICONS.plain
  const label = file?.filename ?? (folder ? folderName(folder, locale) : "")

  if (dragging.type === "file" && count > 1) {
    return (
      <div className="rounded-card w-64 max-w-[calc(100vw-2rem)] border border-primary bg-card p-3 shadow-modal">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="text-label text-foreground">
            {locale === "en-US" ? `${count} files` : `${count} file`}
          </span>
          <Badge variant="light" color="primary">
            {count}
          </Badge>
        </div>
        <div className="flex flex-col gap-1.5">
          {selectedFiles.slice(0, 3).map((entry) => {
            const FileIcon = FILE_ICONS[iconKeyFor(entry)]
            return (
              <div
                key={entry.id}
                className="flex min-w-0 items-center gap-2 rounded-lg bg-secondary px-2 py-1.5"
              >
                <FileIcon
                  className="size-4 shrink-0 text-primary-text"
                  aria-hidden="true"
                />
                <span className="truncate text-caption text-foreground">
                  {entry.filename}
                </span>
              </div>
            )
          })}
          {count > 3 ? (
            <p className="text-caption text-muted-foreground">+{count - 3}</p>
          ) : null}
        </div>
      </div>
    )
  }

  if (view === "grid" && file) {
    return (
      <div className="rounded-card flex w-56 flex-col gap-3 border border-primary bg-card p-3 shadow-modal">
        <div className="flex items-center gap-2">
          <Icon
            className="size-4 shrink-0 text-primary-text"
            aria-hidden="true"
          />
          <span className="min-w-0 flex-1 truncate text-label text-foreground">
            {label}
          </span>
          {count > 1 ? <Badge variant="light">{count}</Badge> : null}
        </div>
        <div className="flex h-28 items-center justify-center rounded-lg bg-secondary text-primary-text">
          <Icon className="size-10" aria-hidden="true" />
        </div>
      </div>
    )
  }

  return (
    <div
      className={cn(
        "rounded-card flex items-center gap-3 border border-primary bg-card p-3 shadow-modal",
        view === "grid" ? "h-20 w-64" : "w-80 max-w-[calc(100vw-2rem)]"
      )}
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-secondary text-primary-text">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1 truncate text-label text-foreground">
        {label}
      </span>
      {count > 1 ? <Badge variant="light">{count}</Badge> : null}
    </div>
  )
}
