"use client"

import { UnstyledButton } from "@mantine/core"

import { useDraggable, useDroppable } from "@dnd-kit/core"
import { cn } from "cn"
import {
  FolderInputIcon,
  Lock,
  MoreVerticalIcon,
  PencilIcon,
  Trash2Icon,
  CheckIcon,
} from "lucide-react"

import { useI18n } from "@/components/locale-provider"
import { Button } from "@/components/mantine/primitives"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/mantine/overlays"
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
  selected,
  selecting,
  onSelect,
  actions,
}: {
  folder: Folder
  view: FileViewMode
  selected: boolean
  selecting: boolean
  onSelect: (folder: Folder, additive: boolean) => void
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
        "workspace-folder-tile relative flex cursor-pointer items-center gap-2.5 rounded-lg border border-border bg-card p-3 transition-colors hover:bg-muted/30",
        view === "grid" && "min-h-16",
        selected && "border-primary bg-secondary/60 ring-1 ring-primary/20",
        isOver && "border-primary bg-secondary",
        isDragging && "opacity-40"
      )}
    >
      {!locked && (
        <UnstyledButton
          type="button"
          aria-label={t(`Pilih folder ${name}`, `Select folder ${name}`)}
          aria-pressed={selected}
          onClick={() => onSelect(folder, true)}
          className={cn(
            "flex size-7 shrink-0 items-center justify-center rounded-md border outline-none focus-visible:ring-2 focus-visible:ring-ring",
            selected
              ? "border-primary bg-primary text-primary-foreground"
              : "border-border bg-card text-transparent hover:border-primary hover:text-primary",
            selecting && !selected && "text-muted-foreground"
          )}
        >
          <CheckIcon className="size-4" aria-hidden="true" />
        </UnstyledButton>
      )}
      <UnstyledButton
        ref={dragRef}
        type="button"
        onClick={(event) => {
          if (selecting) {
            if (!locked && event.detail === 1) onSelect(folder, true)
          } else if (!locked && (event.ctrlKey || event.metaKey)) {
            onSelect(folder, true)
          } else actions.onOpen(folder)
        }}
        className={cn(
          "flex min-w-0 flex-1 items-center gap-3 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-ring",
          locked ? "cursor-pointer" : "cursor-grab active:cursor-grabbing"
        )}
        {...attributes}
        {...listeners}
        aria-pressed={!locked && selecting ? selected : undefined}
      >
        <span
          className={cn(
            "flex size-8 shrink-0 items-center justify-center rounded-lg",
            locked
              ? "bg-secondary text-primary-text"
              : "bg-muted text-muted-foreground"
          )}
          aria-hidden="true"
        >
          <Icon className="size-4" />
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-label text-foreground">{name}</span>
          <span className="text-caption text-muted-foreground">
            {folder.fileCount === 0
              ? t("Kosong", "Empty")
              : t(`${folder.fileCount} file`, `${folder.fileCount} files`)}
          </span>
        </span>
      </UnstyledButton>

      {locked ? (
        <span
          className="shrink-0 text-muted-foreground"
          role="img"
          aria-label={t("Folder bawaan", "Built-in folder")}
          title={t("Folder bawaan", "Built-in folder")}
        >
          <Lock className="size-3.5" aria-hidden="true" />
        </span>
      ) : (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="text"
                iconOnly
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
