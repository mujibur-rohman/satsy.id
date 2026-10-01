"use client"

import { FolderInputIcon } from "lucide-react"

import { useI18n } from "@/components/locale-provider"
import type { Attachment, Folder } from "@/lib/api/types"
import { FILE_ICONS, iconKeyFor } from "@/lib/file-icons"
import { FOLDER_ICONS, folderIconKey, folderName } from "@/lib/files"

export type Dragging = { type: "file" | "folder"; id: string }

type PreviewItem =
  { type: "folder"; value: Folder } | { type: "file"; value: Attachment }

/** Ringkasan kecil yang menunjukkan semua jenis item dalam satu tarikan. */
export function DragGhost({
  dragging,
  folders,
  files,
  selectedFolders,
  selectedFiles,
}: {
  dragging: Dragging
  folders: Folder[]
  files: Attachment[]
  selectedFolders: Folder[]
  selectedFiles: Attachment[]
}) {
  const { locale, t } = useI18n()
  const selected: PreviewItem[] = [
    ...selectedFolders.map((value): PreviewItem => ({ type: "folder", value })),
    ...selectedFiles.map((value): PreviewItem => ({ type: "file", value })),
  ]
  const draggingSelected = selected.some(
    (item) => item.type === dragging.type && item.value.id === dragging.id
  )
  const draggedFolder = folders.find((folder) => folder.id === dragging.id)
  const draggedFile = files.find((file) => file.id === dragging.id)
  const single: PreviewItem | undefined =
    dragging.type === "folder"
      ? draggedFolder
        ? { type: "folder", value: draggedFolder }
        : undefined
      : draggedFile
        ? { type: "file", value: draggedFile }
        : undefined
  const items = draggingSelected ? selected : single ? [single] : []
  if (!items.length) return null

  const ordered = [...items].sort((a, b) =>
    a.type === dragging.type && a.value.id === dragging.id
      ? -1
      : b.type === dragging.type && b.value.id === dragging.id
        ? 1
        : 0
  )
  const folderCount = items.filter((item) => item.type === "folder").length
  const fileCount = items.length - folderCount
  const remaining = items.length - 3

  return (
    <div
      className="pointer-events-none w-72 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-primary/50 bg-card shadow-modal"
      aria-label={t(
        `Memindahkan ${items.length} item: ${fileCount} file dan ${folderCount} folder`,
        `Moving ${items.length} items: ${fileCount} files and ${folderCount} folders`
      )}
    >
      <div className="flex items-center gap-2.5 border-b border-border bg-secondary/55 px-3 py-2.5">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <FolderInputIcon className="size-4" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-foreground">
            {t(
              `Memindahkan ${items.length} item`,
              `Moving ${items.length} items`
            )}
          </p>
          <p className="text-xs text-muted-foreground">
            {t(
              `${fileCount} file · ${folderCount} folder`,
              `${fileCount} files · ${folderCount} folders`
            )}
          </p>
        </div>
      </div>

      <ul className="space-y-0.5 p-2">
        {ordered.slice(0, 3).map((item) => {
          const Icon =
            item.type === "folder"
              ? FOLDER_ICONS[folderIconKey(item.value)]
              : FILE_ICONS[iconKeyFor(item.value)]
          const name =
            item.type === "folder"
              ? folderName(item.value, locale)
              : item.value.filename

          return (
            <li
              key={`${item.type}:${item.value.id}`}
              className="flex min-w-0 items-center gap-2 rounded-lg px-1.5 py-1"
            >
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary-text">
                <Icon className="size-4" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1 truncate text-sm text-foreground">
                {name}
              </span>
              <span className="shrink-0 text-xs text-muted-foreground">
                {item.type === "folder"
                  ? t("Folder", "Folder")
                  : t("File", "File")}
              </span>
            </li>
          )
        })}
      </ul>
      {remaining > 0 && (
        <p className="border-t border-border px-3 py-2 text-xs text-muted-foreground">
          {t(`+${remaining} item lainnya`, `+${remaining} more items`)}
        </p>
      )}
    </div>
  )
}
