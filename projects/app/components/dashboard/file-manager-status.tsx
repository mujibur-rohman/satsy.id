"use client"

import {
  FolderInputIcon,
  MoreVerticalIcon,
  Trash2Icon,
  UploadCloudIcon,
  XIcon,
} from "lucide-react"

import { useI18n } from "@/components/locale-provider"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

/**
 * Apa yang sedang terjadi di manajer berkas, dalam satu baris.
 *
 * Ketiganya saling meniadakan: sasaran jatuh hanya ada selama berkas melayang
 * di atas halaman, dan status unggah hanya masuk akal setelah ia dilepas.
 */
export function FileManagerStatus({
  dropping,
  dropCount,
  selectedCount,
  onClearSelection,
  onMoveSelection,
  onTrashSelection,
  deleting,
}: {
  dropping: boolean
  dropCount: number
  selectedCount: number
  onClearSelection: () => void
  onMoveSelection: () => void
  onTrashSelection: () => void
  deleting: boolean
}) {
  const { t } = useI18n()

  return (
    <>
      {dropping ? (
        <div className="rounded-card flex flex-col items-center justify-center gap-2 border border-dashed border-primary bg-secondary p-6 text-center text-primary-text">
          <UploadCloudIcon className="size-7" aria-hidden="true" />
          <p className="text-label">
            {dropCount > 1
              ? t(
                  `Lepas ${dropCount} file untuk unggah bersama`,
                  `Drop ${dropCount} files to upload together`
                )
              : t("Lepas di sini buat unggah", "Drop here to upload")}
          </p>
        </div>
      ) : null}

      {selectedCount > 0 ? (
        <div className="rounded-card flex flex-wrap items-center gap-3 border border-border bg-card px-4 py-3">
          <p className="text-label text-foreground">
            {t(
              `${selectedCount} file dipilih`,
              `${selectedCount} file${selectedCount === 1 ? "" : "s"} selected`
            )}
          </p>
          <p className="flex-1 text-caption text-muted-foreground">
            {t(
              "Ctrl/Cmd + klik untuk memilih beberapa file. Tarik ke folder untuk memindahkan.",
              "Ctrl/Cmd + click to select multiple files. Drag onto a folder to move."
            )}
          </p>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="text"
                  iconOnly
                  size="sm"
                  aria-label={t("Aksi file terpilih", "Selected file actions")}
                />
              }
            >
              <MoreVerticalIcon />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={onMoveSelection} disabled={deleting}>
                <FolderInputIcon />
                {t("Pindahkan", "Move")}
              </DropdownMenuItem>
              <DropdownMenuItem
                variant="destructive"
                onClick={onTrashSelection}
                disabled={deleting}
              >
                <Trash2Icon />
                {t("Buang ke sampah", "Move to trash")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button variant="text" size="sm" onClick={onClearSelection}>
            <XIcon />
            {t("Batal pilih", "Clear")}
          </Button>
        </div>
      ) : null}
    </>
  )
}
