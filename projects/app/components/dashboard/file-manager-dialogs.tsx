"use client"

import { useI18n } from "@/components/locale-provider"
import { MoveDialog } from "@/components/dashboard/move-dialog"
import { NameDialog } from "@/components/dashboard/name-dialog"
import {
  useMoveAttachments,
  useRenameAttachment,
} from "@/hooks/use-attachments"
import {
  useCreateFolder,
  useMoveFolder,
  useRenameFolder,
} from "@/hooks/use-folders"
import type { Attachment, Folder } from "@/lib/api/types"
import { useMoveFileSelection } from "@/hooks/use-file-selection"
import { folderName } from "@/lib/files"

export type FileDialog =
  | { kind: "new-folder" }
  | { kind: "rename-folder"; folder: Folder }
  | { kind: "move-folder"; folder: Folder }
  | { kind: "rename-file"; file: Attachment }
  | { kind: "move-file"; file: Attachment }
  | { kind: "move-files"; ids: string[]; currentParentId?: string | null }
  | {
      kind: "move-selection"
      fileIds: string[]
      folderIds: string[]
      currentParentId?: string | null
    }

/**
 * Semua dialog manajer file dalam satu tempat.
 *
 * Dialognya dimiliki halaman, bukan kartunya: kartu yang menghilang saat
 * daftarnya dimuat ulang akan ikut menutup dialog yang sedang diisi.
 */
export function FileManagerDialogs({
  dialog,
  folders,
  folderId,
  onClose,
  onMoved,
}: {
  dialog: FileDialog
  folders: Folder[]
  folderId: string | null
  onClose: () => void
  onMoved: () => void
}) {
  const { locale, t } = useI18n()
  const createFolder = useCreateFolder()
  const renameFolder = useRenameFolder()
  const moveFolder = useMoveFolder()
  const renameFile = useRenameAttachment()
  const moveFiles = useMoveAttachments()
  const moveSelection = useMoveFileSelection()

  switch (dialog.kind) {
    case "new-folder":
      return (
        <NameDialog
          title={t("Folder baru", "New folder")}
          description={t(
            "Folder ini dibuat di tempat yang sedang kamu buka.",
            "The folder is created where you are right now."
          )}
          label={t("Nama folder", "Folder name")}
          placeholder={t(
            "Misalnya, Kontrak 2026",
            "For example, Contracts 2026"
          )}
          submitLabel={t("Buat folder", "Create folder")}
          busy={createFolder.isPending}
          onClose={onClose}
          onSubmit={(name) =>
            createFolder.mutateAsync({ name, parentId: folderId })
          }
        />
      )

    case "rename-folder":
      return (
        <NameDialog
          title={t("Ganti nama folder", "Rename folder")}
          description={t(
            "Isinya tetap, cuma namanya yang berubah.",
            "The contents stay put; only the name changes."
          )}
          label={t("Nama folder", "Folder name")}
          initial={folderName(dialog.folder, locale)}
          submitLabel={t("Simpan", "Save")}
          busy={renameFolder.isPending}
          onClose={onClose}
          onSubmit={(name) =>
            renameFolder.mutateAsync({ id: dialog.folder.id, name })
          }
        />
      )

    case "move-folder":
      return (
        <MoveDialog
          folders={folders}
          title={t(
            `Pindahkan ${folderName(dialog.folder, locale)}`,
            `Move ${folderName(dialog.folder, locale)}`
          )}
          movingFolderId={dialog.folder.id}
          currentParentId={dialog.folder.parentId}
          busy={moveFolder.isPending}
          onClose={onClose}
          onSubmit={(parentId) =>
            moveFolder.mutateAsync({ id: dialog.folder.id, parentId })
          }
        />
      )

    case "rename-file":
      return (
        <NameDialog
          title={t("Ganti nama file", "Rename file")}
          description={t(
            "Isi yang sudah dibaca Satsy tidak ikut berubah.",
            "What satsy already read stays as it is."
          )}
          label={t("Nama file", "File name")}
          initial={dialog.file.filename}
          submitLabel={t("Simpan", "Save")}
          busy={renameFile.isPending}
          onClose={onClose}
          onSubmit={(filename) =>
            renameFile.mutateAsync({ id: dialog.file.id, filename })
          }
        />
      )

    case "move-files":
      return (
        <MoveDialog
          folders={folders}
          title={t(
            `Pindahkan ${dialog.ids.length} file`,
            `Move ${dialog.ids.length} files`
          )}
          currentParentId={dialog.currentParentId}
          busy={moveFiles.isPending}
          onClose={onClose}
          onSubmit={async (target) => {
            await moveFiles.mutateAsync({ ids: dialog.ids, folderId: target })
            onMoved()
          }}
        />
      )

    case "move-selection":
      return (
        <MoveDialog
          folders={folders}
          title={t("Pindahkan pilihan", "Move selection")}
          movingFolderIds={dialog.folderIds}
          allowSelectedDestination={
            dialog.fileIds.length + dialog.folderIds.length > 1
          }
          currentParentId={dialog.currentParentId}
          busy={moveSelection.isPending}
          onClose={onClose}
          onSubmit={async (targetId) => {
            await moveSelection.mutateAsync({
              fileIds: dialog.fileIds,
              folderIds: dialog.folderIds.filter((id) => id !== targetId),
              targetId,
            })
            onMoved()
          }}
        />
      )

    default:
      return (
        <MoveDialog
          folders={folders}
          title={t(
            `Pindahkan ${dialog.file.filename}`,
            `Move ${dialog.file.filename}`
          )}
          currentParentId={dialog.file.folderId}
          busy={moveFiles.isPending}
          onClose={onClose}
          onSubmit={(target) =>
            moveFiles.mutateAsync({ ids: [dialog.file.id], folderId: target })
          }
        />
      )
  }
}
