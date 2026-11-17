"use client"

import { useState } from "react"
import {
  CheckIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  PauseIcon,
  PlayIcon,
  UploadIcon,
  XIcon,
} from "lucide-react"

import { useI18n } from "@/components/locale-provider"
import { Button } from "@/components/mantine/primitives"
import { formatBytes } from "@/lib/format"
import type { FileUpload } from "./use-file-uploads"

export function FileUploadPanel({
  uploads,
  onAdd,
  onPause,
  onResume,
  onCancel,
  onClearFinished,
}: {
  uploads: FileUpload[]
  onAdd: () => void
  onPause: (id: number) => void
  onResume: (id: number) => void
  onCancel: (id: number) => void
  onClearFinished: () => void
}) {
  const { t } = useI18n()
  const [collapsed, setCollapsed] = useState(false)
  if (!uploads.length) return null

  const active = uploads.filter(
    (item) =>
      item.status === "queued" ||
      item.status === "uploading" ||
      item.status === "finalizing"
  ).length
  const finished = uploads.filter((item) => item.status === "done").length

  return (
    <aside
      className="fixed right-3 bottom-3 left-3 z-50 flex max-h-[min(70vh,32rem)] flex-col overflow-hidden rounded-xl border border-border bg-card shadow-modal sm:right-6 sm:bottom-6 sm:left-auto sm:w-96"
      aria-label={t("Progres unggahan", "Upload progress")}
    >
      <div className="flex items-center gap-2 border-b border-border px-3 py-2.5">
        <span className="min-w-0 flex-1 truncate text-label text-foreground">
          {active
            ? t(
                `Mengunggah ${active} file`,
                `Uploading ${active} file${active === 1 ? "" : "s"}`
              )
            : finished
              ? t(
                  `${finished} file selesai`,
                  `${finished} file${finished === 1 ? "" : "s"} completed`
                )
              : t("Unggahan file", "File uploads")}
        </span>
        <Button
          variant="text"
          size="sm"
          iconOnly
          onClick={onAdd}
          aria-label={t("Tambah file", "Add files")}
        >
          <UploadIcon />
        </Button>
        {finished > 0 && (
          <Button
            variant="text"
            size="sm"
            iconOnly
            onClick={onClearFinished}
            aria-label={t("Bersihkan yang selesai", "Clear completed")}
          >
            <CheckIcon />
          </Button>
        )}
        <Button
          variant="text"
          size="sm"
          iconOnly
          onClick={() => setCollapsed((value) => !value)}
          aria-label={
            collapsed
              ? t("Tampilkan unggahan", "Expand uploads")
              : t("Sembunyikan unggahan", "Collapse uploads")
          }
        >
          {collapsed ? <ChevronUpIcon /> : <ChevronDownIcon />}
        </Button>
      </div>
      {!collapsed && (
        <ul className="min-h-0 overflow-y-auto p-2">
          {uploads.map((item) => (
            <li
              key={item.id}
              className="flex items-center gap-2 rounded-lg px-2 py-2 hover:bg-muted/50"
            >
              <div className="min-w-0 flex-1">
                <p
                  className="truncate text-sm font-medium text-foreground"
                  title={item.name}
                >
                  {item.name}
                </p>
                <p className="text-caption text-muted-foreground">
                  {item.status === "done"
                    ? t("Selesai", "Complete")
                    : item.status === "paused"
                      ? t("Dijeda", "Paused")
                      : item.status === "failed"
                        ? t("Gagal", "Failed")
                        : item.status === "finalizing"
                          ? t("Menyelesaikan", "Finishing")
                          : item.status === "queued"
                            ? t("Menunggu", "Waiting")
                            : t("Mengunggah", "Uploading")}
                  {` · ${formatBytes(item.size)} · ${item.progress}%`}
                </p>
                <div
                  className="mt-1 h-1.5 overflow-hidden rounded-full bg-secondary"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={item.progress}
                  aria-label={item.name}
                >
                  <div
                    className="h-full bg-primary transition-[width]"
                    style={{ width: `${item.progress}%` }}
                  />
                </div>
                {item.error && (
                  <p className="mt-1 text-caption text-destructive-text">
                    {item.error}
                  </p>
                )}
              </div>
              {item.status === "uploading" || item.status === "queued" ? (
                <Button
                  variant="text"
                  size="sm"
                  iconOnly
                  onClick={() => onPause(item.id)}
                  aria-label={t(`Jeda ${item.name}`, `Pause ${item.name}`)}
                >
                  <PauseIcon />
                </Button>
              ) : item.status === "paused" || item.status === "failed" ? (
                <Button
                  variant="text"
                  size="sm"
                  iconOnly
                  onClick={() => onResume(item.id)}
                  aria-label={t(
                    `Lanjutkan ${item.name}`,
                    `Resume ${item.name}`
                  )}
                >
                  <PlayIcon />
                </Button>
              ) : null}
              {item.status !== "done" && item.status !== "finalizing" && (
                <Button
                  variant="text"
                  size="sm"
                  iconOnly
                  onClick={() => onCancel(item.id)}
                  aria-label={t(`Batalkan ${item.name}`, `Cancel ${item.name}`)}
                >
                  <XIcon />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </aside>
  )
}
