"use client"

import { cn } from "cn"
import {
  FolderIcon,
  MoreVerticalIcon,
  RotateCcwIcon,
  Trash2Icon,
} from "lucide-react"

import { useI18n } from "@/components/locale-provider"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty"
import { Skeleton } from "@/components/ui/skeleton"
import {
  usePurgeAttachment,
  useRestoreAttachment,
  useTrashedAttachments,
} from "@/hooks/use-attachments"
import { useRestoreFolder, useTrashedFolders } from "@/hooks/use-folders"
import { formatBytes, formatDate } from "@/lib/format"
import { FILE_ICONS, iconKeyFor } from "@/lib/file-icons"
import { folderName, type FileViewMode } from "@/lib/files"

/**
 * Sampah menampilkan yang dibuang, bukan semua yang ikut terbawa.
 *
 * Folder yang dibuang membawa isinya; menampilkan isinya lagi berarti
 * menawarkan pemulihan satuan yang hasilnya tidak ke mana-mana.
 */
export function FileTrash({ view }: { view: FileViewMode }) {
  const { locale, t } = useI18n()
  const folders = useTrashedFolders()
  const files = useTrashedAttachments()
  const restoreFolder = useRestoreFolder()
  const restoreFile = useRestoreAttachment()
  const purge = usePurgeAttachment()

  if (folders.isPending || files.isPending) {
    return (
      <div
        className={cn(
          "grid gap-3",
          view === "grid"
            ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
            : "grid-cols-1"
        )}
        aria-busy="true"
      >
        {[0, 1, 2].map((row) => (
          <Skeleton
            key={row}
            className={cn(
              "rounded-card w-full",
              view === "grid" ? "h-36" : "h-16"
            )}
          />
        ))}
      </div>
    )
  }

  const trashedFolders = folders.data?.folders ?? []
  const trashedFiles = files.data?.attachments ?? []

  if (trashedFolders.length === 0 && trashedFiles.length === 0) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>{t("Sampah kosong", "The trash is empty")}</EmptyTitle>
          <EmptyDescription>
            {t(
              "File dan folder yang kamu buang berhenti di sini dulu, lengkap sampai kamu hapus permanen.",
              "Files and folders you delete stop here first, intact until you delete them for good."
            )}
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }

  return (
    <ul
      className={cn(
        "grid gap-3",
        view === "grid"
          ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
          : "grid-cols-1"
      )}
    >
      {trashedFolders.map((folder) => (
        <TrashRow
          key={folder.id}
          icon={FolderIcon}
          title={folderName(folder, locale)}
          meta={t(
            `Folder · dibuang ${formatDate(folder.deletedAt ?? folder.updatedAt, undefined, locale)}`,
            `Folder · deleted ${formatDate(folder.deletedAt ?? folder.updatedAt, undefined, locale)}`
          )}
          busy={restoreFolder.isPending}
          view={view}
          onRestore={() => restoreFolder.mutate(folder.id)}
        />
      ))}

      {trashedFiles.map((file) => (
        <TrashRow
          key={file.id}
          icon={FILE_ICONS[iconKeyFor(file)]}
          title={file.filename}
          meta={[
            file.sizeBytes ? formatBytes(file.sizeBytes) : null,
            formatDate(file.createdAt, undefined, locale),
          ]
            .filter(Boolean)
            .join(" · ")}
          busy={restoreFile.isPending || purge.isPending}
          view={view}
          onRestore={() => restoreFile.mutate(file.id)}
          onPurge={() => purge.mutate(file.id)}
        />
      ))}
    </ul>
  )
}

function TrashRow({
  icon: Icon,
  title,
  meta,
  busy,
  view,
  onRestore,
  onPurge,
}: {
  icon: React.ComponentType<{ className?: string }>
  title: string
  meta: string
  busy: boolean
  view: FileViewMode
  onRestore: () => void
  onPurge?: () => void
}) {
  const { t } = useI18n()

  return (
    <li
      className={cn(
        "rounded-card flex gap-3 border border-border bg-card p-3",
        view === "grid" ? "min-h-36 flex-col items-stretch" : "items-center"
      )}
    >
      <span
        className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground"
        aria-hidden="true"
      >
        <Icon className="size-5" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="truncate text-label text-foreground">{title}</p>
        <p className="text-caption text-muted-foreground">{meta}</p>
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="text"
              iconOnly
              className="size-11 shrink-0"
              aria-label={t(`Aksi untuk ${title}`, `Actions for ${title}`)}
            />
          }
        >
          <MoreVerticalIcon />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={onRestore} disabled={busy}>
            <RotateCcwIcon />
            {t("Pulihkan", "Restore")}
          </DropdownMenuItem>
          {onPurge && (
            <DropdownMenuItem
              variant="destructive"
              onClick={onPurge}
              disabled={busy}
            >
              <Trash2Icon />
              {t("Hapus permanen", "Delete for good")}
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  )
}
