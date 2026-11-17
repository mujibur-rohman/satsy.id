"use client"

import {
  FolderInputIcon,
  CheckIcon,
  Trash2Icon,
  UploadCloudIcon,
  XIcon,
} from "lucide-react"

import { useI18n } from "@/components/locale-provider"
import { Button } from "@/components/mantine/primitives"

/** Status unggah dan bilah aksi untuk pilihan file maupun folder. */
export function FileManagerStatus({
  dropping,
  dropCount,
  selectedCount,
  selectedFiles,
  selectedFolders,
  selecting,
  onClearSelection,
  onMoveSelection,
  onTrashSelection,
  deleting,
}: {
  dropping: boolean
  dropCount: number
  selectedCount: number
  selectedFiles: number
  selectedFolders: number
  selecting: boolean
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

      {selecting ? (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-primary/25 bg-secondary/45 px-4 py-3 sm:px-5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <CheckIcon className="size-4" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-foreground">
              {selectedCount
                ? t(
                    `${selectedCount} item dipilih`,
                    `${selectedCount} items selected`
                  )
                : t("Pilih file atau folder", "Select files or folders")}
            </p>
            <p className="text-xs text-muted-foreground">
              {selectedCount
                ? t(
                    `${selectedFiles} file · ${selectedFolders} folder`,
                    `${selectedFiles} files · ${selectedFolders} folders`
                  )
                : t(
                    "Klik item untuk menambah pilihan.",
                    "Click items to select them."
                  )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outlined"
              size="sm"
              onClick={onMoveSelection}
              disabled={!selectedCount || deleting}
            >
              <FolderInputIcon data-icon="inline-start" />
              {t("Pindahkan", "Move")}
            </Button>
            <Button
              variant="outlined"
              size="sm"
              onClick={onTrashSelection}
              disabled={!selectedCount || deleting}
              loading={deleting}
            >
              <Trash2Icon data-icon="inline-start" />
              {t("Ke sampah", "Trash")}
            </Button>
            <Button
              variant="text"
              size="sm"
              onClick={onClearSelection}
              disabled={deleting}
            >
              <XIcon />
              {t("Selesai", "Done")}
            </Button>
          </div>
        </div>
      ) : null}
    </>
  )
}
