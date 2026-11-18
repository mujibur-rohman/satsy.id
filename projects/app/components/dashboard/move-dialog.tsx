"use client"

import { Radio, UnstyledButton } from "@mantine/core"

import { useState } from "react"
import { CheckIcon, FolderIcon } from "lucide-react"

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

        <Radio.Group
          value={target ?? "__root__"}
          onChange={(value) => setTarget(value === "__root__" ? null : value)}
          aria-label={t("Folder tujuan", "Destination folder")}
        >
          <ul className="workspace-folder-picker">
            <li>
              <Choice
                value="__root__"
                label={t("Semua file", "All files")}
                icon={FolderIcon}
                depth={0}
                selected={target === null}
              />
            </li>
            <Branch
              folders={folders}
              parentId={null}
              depth={1}
              forbidden={forbidden}
              target={target}
            />
          </ul>
        </Radio.Group>
        {currentParentId !== undefined && target === currentParentId && (
          <p className="text-sm text-muted-foreground">
            {t(
              "Pilihan sudah berada di folder ini. Pilih folder tujuan lain.",
              "The selection is already in this folder. Choose another destination."
            )}
          </p>
        )}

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
}: {
  folders: Folder[]
  parentId: string | null
  depth: number
  forbidden: Set<string>
  target: string | null
}) {
  const { locale } = useI18n()

  return (
    <>
      {childrenOf(folders, parentId).map((folder) => (
        <li key={folder.id}>
          <Choice
            value={folder.id}
            label={folderName(folder, locale)}
            icon={FOLDER_ICONS[folderIconKey(folder)]}
            depth={depth}
            disabled={forbidden.has(folder.id)}
            selected={target === folder.id}
          />
          <ul>
            <Branch
              folders={folders}
              parentId={folder.id}
              depth={depth + 1}
              forbidden={forbidden}
              target={target}
            />
          </ul>
        </li>
      ))}
    </>
  )
}

function Choice({
  value,
  label,
  icon: Icon,
  depth,
  selected,
  disabled,
}: {
  value: string
  label: string
  icon?: React.ComponentType<{ className?: string }>
  depth: number
  selected: boolean
  disabled?: boolean
}) {
  const content = (
    <>
      {Icon ? <Icon className="size-4 shrink-0" aria-hidden="true" /> : null}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {selected ? (
        <CheckIcon className="size-4 shrink-0" aria-hidden="true" />
      ) : null}
    </>
  )
  const style = { paddingInlineStart: `${depth * 16 + 12}px` }
  // Disabled destinations stay outside Mantine Card's name-based arrow navigation.
  if (disabled)
    return (
      <UnstyledButton
        type="button"
        disabled
        role="radio"
        aria-checked={false}
        aria-label={label}
        style={style}
        className="workspace-folder-choice opacity-40"
      >
        {content}
      </UnstyledButton>
    )
  return (
    <Radio.Card
      value={value}
      withBorder={false}
      aria-label={label}
      style={style}
      className="workspace-folder-choice"
    >
      {content}
    </Radio.Card>
  )
}
