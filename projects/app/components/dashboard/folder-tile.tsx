"use client"

import { useDraggable, useDroppable } from "@dnd-kit/core"
import { cn } from "cn"
import {
  FolderInputIcon,
  Lock,
  MoreVerticalIcon,
  PencilIcon,
  Trash2Icon,
} from "lucide-react"

import { useI18n } from "@/components/locale-provider"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { Folder } from "@/lib/api/types"
import {
  FOLDER_ICONS,
  folderIconKey,
  folderName,
  type FileViewMode,
} from "@/lib/files"

export interface FolderActions {
  onOpen: (folder: Folder) => void
  onRename: (folder: Folder) => void
  onMove: (folder: Folder) => void
  onTrash: (folder: Folder) => void
}

/**
 * Satu folder, sekaligus tujuan jatuhnya sesuatu.
 *
 * Folder bawaan tidak ikut bisa ditarik: ia harus tetap ada di tempatnya, dan
 * tuas yang bergerak padahal hasilnya selalu ditolak lebih membingungkan
 * daripada tuas yang memang tidak ada.
 */
export function FolderTile({
  folder,
  view,
  actions,
}: {
  folder: Folder
  view: FileViewMode
  actions: FolderActions
}) {
  const { locale, t } = useI18n()
  const Icon = FOLDER_ICONS[folderIconKey(folder)]
  const locked = folder.systemKind !== null
  const name = folderName(folder, locale)
  const { setNodeRef: dropRef, isOver } = useDroppable({
    id: `folder:${folder.id}`,
    data: { folderId: folder.id },
  })
  const {
    setNodeRef: dragRef,
    attributes,
    listeners,
    isDragging,
  } = useDraggable({
    id: `drag-folder:${folder.id}`,
    disabled: locked,
    data: { type: "folder", id: folder.id },
  })

  return (
    <div
      ref={dropRef}
      className={cn(
        "relative flex cursor-pointer items-center gap-3 rounded-lg border border-border bg-card p-3 shadow-card transition-colors hover:bg-muted/50",
        view === "grid" && "min-h-20",
        isOver && "border-primary bg-secondary",
        isDragging && "opacity-40"
      )}
    >
      <button
        ref={dragRef}
        type="button"
        onClick={() => actions.onOpen(folder)}
        className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
        {...attributes}
        {...listeners}
      >
        <span
          className={cn(
            "flex size-10 shrink-0 items-center justify-center rounded-full",
            locked
              ? "bg-secondary text-primary-text"
              : "bg-muted text-muted-foreground"
          )}
          aria-hidden="true"
        >
          <Icon className="size-5" />
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-label text-foreground">{name}</span>
          <span className="text-caption text-muted-foreground">
            {folder.fileCount === 0
              ? t("Kosong", "Empty")
              : t(`${folder.fileCount} file`, `${folder.fileCount} files`)}
          </span>
        </span>
      </button>

      {locked ? (
        <span className="shrink-0 pr-1 text-caption text-muted-foreground">
          <Lock className="h-4 w-4" />
        </span>
      ) : (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="icon"
                className="size-11 shrink-0"
                aria-label={t(`Aksi untuk ${name}`, `Actions for ${name}`)}
              />
            }
          >
            <MoreVerticalIcon />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => actions.onRename(folder)}>
              <PencilIcon />
              {t("Ganti nama", "Rename")}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => actions.onMove(folder)}>
              <FolderInputIcon />
              {t("Pindahkan", "Move")}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              onClick={() => actions.onTrash(folder)}
            >
              <Trash2Icon />
              {t("Buang ke sampah", "Move to trash")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  )
}
