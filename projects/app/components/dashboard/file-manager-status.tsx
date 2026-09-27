"use client"

import {
  FolderInputIcon,
  LoaderCircleIcon,
  Trash2Icon,
  UploadCloudIcon,
  XIcon,
} from "lucide-react"

import { useI18n } from "@/components/locale-provider"
import { Button } from "@/components/ui/button"

/**
 * Apa yang sedang terjadi di manajer berkas, dalam satu baris.
 *
 * Ketiganya saling meniadakan: sasaran jatuh hanya ada selama berkas melayang
 * di atas halaman, dan status unggah hanya masuk akal setelah ia dilepas.
 */
export function FileManagerStatus({
  dropping,
  dropCount,
  pendingUploads,
  selectedCount,
  onClearSelection,
  onMoveSelection,
  onTrashSelection,
  deleting,
}: {
  dropping: boolean
  dropCount: number
  pendingUploads: { id: number; name: string }[]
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
      ) : pendingUploads.length ? (
        <div
          className="rounded-card flex flex-col gap-2 border border-border bg-card px-4 py-3"
          aria-live="polite"
        >
          <p className="flex items-center gap-2 text-label text-foreground">
            <LoaderCircleIcon
              className="size-4 animate-spin"
              aria-hidden="true"
            />
            {t(
              `Mengunggah ${pendingUploads.length} file…`,
              `Uploading ${pendingUploads.length} files…`
            )}
          </p>
          <ul className="flex flex-wrap gap-1.5">
            {pendingUploads.slice(0, 4).map((file) => (
              <li
                key={file.id}
                className="max-w-48 truncate rounded-md bg-secondary px-2 py-1 text-caption text-muted-foreground"
                title={file.name}
              >
                {file.name}
              </li>
            ))}
            {pendingUploads.length > 4 ? (
              <li className="px-2 py-1 text-caption text-muted-foreground">
                +{pendingUploads.length - 4}
              </li>
            ) : null}
          </ul>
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
              "Tarik salah satunya ke folder atau ke remah roti di atas buat mindahin semuanya.",
              "Drag any of them onto a folder or a breadcrumb above to move them all."
            )}
          </p>
          <Button
            variant="outlined"
            size="sm"
            onClick={onMoveSelection}
            disabled={deleting}
          >
            <FolderInputIcon data-icon="inline-start" />
            {t("Pindahkan", "Move")}
          </Button>
          <Button
            variant="outlined"
            size="sm"
            onClick={onTrashSelection}
            disabled={deleting}
          >
            <Trash2Icon data-icon="inline-start" />
            {t("Hapus", "Delete")}
          </Button>
          <Button variant="text" size="sm" onClick={onClearSelection}>
            <XIcon />
            {t("Batal pilih", "Clear")}
          </Button>
        </div>
      ) : null}
    </>
  )
}
