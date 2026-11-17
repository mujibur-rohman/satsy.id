"use client"

import { UnstyledButton } from "@mantine/core"

import { useState } from "react"
import { cn } from "cn"
import { CheckIcon } from "lucide-react"

import { useI18n } from "@/components/locale-provider"
import { Button } from "@/components/mantine/primitives"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/mantine/overlays"
import type { Folder } from "@/lib/api/types"
import {
  FOLDER_ICONS,
  childrenOf,
  descendantIds,
  folderIconKey,
  folderName,
} from "@/lib/files"

/**
 * Pemilih tujuan. Pohonnya digambar utuh, bukan satu tingkat per klik: yang
 * dicari orang saat memindahkan sesuatu adalah tempat yang sudah ia tahu ada,
 * dan menyembunyikannya di balik navigasi membuat ia harus mencari dua kali.
 */
export function MoveDialog({
  folders,
  title,
  /** Folder yang sedang dipindah — ia dan turunannya tidak boleh jadi tujuan. */
  movingFolderId,
  movingFolderIds,
  allowSelectedDestination = false,
  currentParentId,
  busy,
  onSubmit,
  onClose,
}: {
  folders: Folder[]
  title: string
  movingFolderId?: string
  movingFolderIds?: string[]
  allowSelectedDestination?: boolean
  currentParentId?: string | null
  busy: boolean
  onSubmit: (folderId: string | null) => Promise<unknown>
  onClose: () => void
}) {
  const { t } = useI18n()
  const [target, setTarget] = useState<string | null>(currentParentId ?? null)
  const forbidden = new Set<string>()
  const movingIds = movingFolderIds ?? (movingFolderId ? [movingFolderId] : [])
  for (const id of movingIds) {
    if (!allowSelectedDestination) forbidden.add(id)
    for (const descendant of descendantIds(folders, id))
      forbidden.add(descendant)
  }

  async function submit() {
    if (busy) return

    try {
      await onSubmit(target)
      onClose()
    } catch {
      // Hook mutasi menampilkan pesan API dan menahan dialognya.
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose()
      }}
    >
      <DialogContent showCloseButton={false} className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {t("Pilih folder tujuannya.", "Choose where it should go.")}
          </DialogDescription>
        </DialogHeader>

        <ul className="max-h-[50dvh] overflow-y-auto rounded-xl border border-border p-1">
          <Choice
            label={t("Paling atas", "Top level")}
            depth={0}
            selected={target === null}
            onSelect={() => setTarget(null)}
          />
          <Branch
            folders={folders}
            parentId={null}
            depth={1}
            forbidden={forbidden}
            target={target}
            onSelect={setTarget}
          />
        </ul>

        <DialogFooter>
          <Button
            type="button"
            variant="text"
            onClick={onClose}
            disabled={busy}
          >
            {t("Batal", "Cancel")}
          </Button>
          <Button
            type="button"
            onClick={submit}
            loading={busy}
            disabled={
              busy ||
              (currentParentId !== undefined && target === currentParentId)
            }
          >
            {t("Pindahkan", "Move")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function Branch({
  folders,
  parentId,
  depth,
  forbidden,
  target,
  onSelect,
}: {
  folders: Folder[]
  parentId: string | null
  depth: number
  forbidden: Set<string>
  target: string | null
  onSelect: (id: string) => void
}) {
  const { locale } = useI18n()

  return (
    <>
      {childrenOf(folders, parentId).map((folder) => (
        <li key={folder.id}>
          <Choice
            label={folderName(folder, locale)}
            icon={FOLDER_ICONS[folderIconKey(folder)]}
            depth={depth}
            disabled={forbidden.has(folder.id)}
            selected={target === folder.id}
            onSelect={() => onSelect(folder.id)}
          />
          <ul>
            <Branch
              folders={folders}
              parentId={folder.id}
              depth={depth + 1}
              forbidden={forbidden}
              target={target}
              onSelect={onSelect}
            />
          </ul>
        </li>
      ))}
    </>
  )
}

function Choice({
  label,
  icon: Icon,
  depth,
  selected,
  disabled,
  onSelect,
}: {
  label: string
  icon?: React.ComponentType<{ className?: string }>
  depth: number
  selected: boolean
  disabled?: boolean
  onSelect: () => void
}) {
  return (
    <UnstyledButton
      type="button"
      disabled={disabled}
      onClick={onSelect}
      style={{ paddingInlineStart: `${depth * 16 + 12}px` }}
      className={cn(
        "flex min-h-11 w-full items-center gap-2 rounded-lg pr-3 text-left text-body outline-none focus-visible:ring-2 focus-visible:ring-ring",
        selected
          ? "bg-secondary text-primary-text"
          : "text-foreground hover:bg-muted",
        disabled && "pointer-events-none opacity-40"
      )}
    >
      {Icon ? <Icon className="size-4 shrink-0" aria-hidden="true" /> : null}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {selected ? <CheckIcon className="size-4 shrink-0" /> : null}
    </UnstyledButton>
  )
}
