"use client"

import { UploadCloudIcon, XIcon } from "lucide-react"

import { useI18n } from "@/components/locale-provider"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"

/**
 * Apa yang sedang terjadi di manajer berkas, dalam satu baris.
 *
 * Ketiganya saling meniadakan: sasaran jatuh hanya ada selama berkas melayang
 * di atas halaman, dan status unggah hanya masuk akal setelah ia dilepas.
 */
export function FileManagerStatus({
  dropping,
  uploading,
  selectedCount,
  onClearSelection,
}: {
  dropping: boolean
  uploading: boolean
  selectedCount: number
  onClearSelection: () => void
}) {
  const { t } = useI18n()

  return (
    <>
      {dropping ? (
        <p className="rounded-card flex items-center justify-center gap-2 border border-dashed border-primary bg-secondary p-6 text-label text-primary-text">
          <UploadCloudIcon className="size-5" aria-hidden="true" />
          {t("Lepas di sini buat unggah", "Drop here to upload")}
        </p>
      ) : uploading ? (
        <p
          className="flex items-center gap-2 text-body text-muted-foreground"
          aria-live="polite"
        >
          <Spinner />
          {t("Lagi diunggah…", "Uploading…")}
        </p>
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
          <Button variant="ghost" size="sm" onClick={onClearSelection}>
            <XIcon />
            {t("Batal pilih", "Clear")}
          </Button>
        </div>
      ) : null}
    </>
  )
}
