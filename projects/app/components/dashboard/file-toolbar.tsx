"use client"

import { useDroppable } from "@dnd-kit/core"
import { cn } from "cn"
import {
  ChevronRightIcon,
  FolderPlusIcon,
  Grid2X2Icon,
  HardDriveIcon,
  ListIcon,
  SearchIcon,
  Trash2Icon,
  UploadIcon,
} from "lucide-react"

import { useI18n } from "@/components/locale-provider"
import { Button } from "@/components/ui/button"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import type { AttachmentSort, Folder } from "@/lib/api/types"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { folderName, type FileViewMode } from "@/lib/files"

const SORTS: { value: AttachmentSort; label: [string, string] }[] = [
  { value: "newest", label: ["Terbaru", "Newest"] },
  { value: "oldest", label: ["Terlama", "Oldest"] },
  { value: "name", label: ["Nama", "Name"] },
  { value: "largest", label: ["Terbesar", "Largest"] },
]

export function FileToolbar({
  path,
  search,
  sort,
  view,
  inTrash,
  canUpload,
  onOpen,
  onSearch,
  onSort,
  onViewChange,
  onNewFolder,
  onUpload,
  onToggleTrash,
}: {
  path: Folder[]
  search: string
  sort: AttachmentSort
  view: FileViewMode
  inTrash: boolean
  canUpload: boolean
  onOpen: (id: string | null) => void
  onSearch: (value: string) => void
  onSort: (value: AttachmentSort) => void
  onViewChange: (value: FileViewMode) => void
  onNewFolder: () => void
  onUpload: () => void
  onToggleTrash: () => void
}) {
  const { t } = useI18n()

  return (
    <div className="flex flex-col gap-4">
      <div className="flex min-w-0 flex-col items-stretch gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <Breadcrumb path={path} inTrash={inTrash} onOpen={onOpen} />

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:justify-end">
          <ToggleGroup
            value={[view]}
            onValueChange={(value) =>
              value[0] && onViewChange(value[0] as FileViewMode)
            }
            variant="outline"
            size="sm"
            spacing={0}
            aria-label={t("Pilih tampilan file", "Choose file view")}
          >
            <ToggleGroupItem
              value="list"
              aria-label={t("Tampilan daftar", "List view")}
              className="min-h-11 min-w-11 px-2.5"
            >
              <ListIcon data-icon="inline-start" />
              <span className="hidden lg:inline">{t("Daftar", "List")}</span>
            </ToggleGroupItem>
            <ToggleGroupItem
              value="grid"
              aria-label={t("Tampilan grid", "Grid view")}
              className="min-h-11 min-w-11 px-2.5"
            >
              <Grid2X2Icon data-icon="inline-start" />
              <span className="hidden lg:inline">Grid</span>
            </ToggleGroupItem>
          </ToggleGroup>

          <Button
            variant={inTrash ? "secondary" : "ghost"}
            size="sm"
            onClick={onToggleTrash}
            className="size-11 sm:w-auto sm:px-3"
          >
            {inTrash ? <HardDriveIcon /> : <Trash2Icon />}
            <span className="sr-only sm:not-sr-only">
              {inTrash
                ? t("Kembali ke file", "Back to files")
                : t("Sampah", "Trash")}
            </span>
          </Button>
          {!inTrash && (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={onNewFolder}
                className="size-11 sm:w-auto sm:px-3"
              >
                <FolderPlusIcon />
                <span className="sr-only sm:not-sr-only">
                  {t("Folder baru", "New folder")}
                </span>
              </Button>
              {canUpload ? (
                <Button
                  size="sm"
                  onClick={onUpload}
                  className="size-11 sm:w-auto sm:px-3"
                >
                  <UploadIcon />
                  <span className="sr-only sm:not-sr-only">
                    {t("Unggah", "Upload")}
                  </span>
                </Button>
              ) : null}
            </>
          )}
        </div>
      </div>

      {!inTrash && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <InputGroup className="min-h-12 w-full sm:max-w-sm">
            <InputGroupAddon>
              <SearchIcon />
            </InputGroupAddon>
            <InputGroupInput
              value={search}
              onChange={(event) => onSearch(event.target.value)}
              aria-label={t("Cari file", "Search files")}
              placeholder={t(
                "Cari nama file atau isinya…",
                "Search file names or contents…"
              )}
            />
          </InputGroup>

          <Select
            value={sort}
            onValueChange={(value) => onSort(value as AttachmentSort)}
          >
            <SelectTrigger
              className="min-h-12 sm:w-44"
              aria-label={t("Urutkan", "Sort")}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SORTS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {t(...option.label)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
    </div>
  )
}

function Breadcrumb({
  path,
  inTrash,
  onOpen,
}: {
  path: Folder[]
  inTrash: boolean
  onOpen: (id: string | null) => void
}) {
  const { locale, t } = useI18n()

  if (inTrash) {
    return <p className="text-h3 text-foreground">{t("Sampah", "Trash")}</p>
  }

  return (
    <nav
      className="min-w-0 overflow-x-auto pb-1 sm:overflow-visible sm:pb-0"
      aria-label={t("Lokasi folder", "Folder location")}
    >
      <ol className="flex w-max min-w-full items-center gap-1 sm:w-auto sm:min-w-0 sm:flex-wrap">
        <li>
          <Crumb
            id={null}
            label={t("Semua file", "All files")}
            current={path.length === 0}
            onClick={() => onOpen(null)}
          />
        </li>
        {path.map((folder, index) => (
          <li key={folder.id} className="flex items-center gap-1">
            <ChevronRightIcon
              className="size-4 text-muted-foreground"
              aria-hidden="true"
            />
            <Crumb
              id={folder.id}
              label={folderName(folder, locale)}
              current={index === path.length - 1}
              onClick={() => onOpen(folder.id)}
            />
          </li>
        ))}
      </ol>
    </nav>
  )
}

/**
 * Remah roti juga tujuan jatuhnya sesuatu.
 *
 * Tanpa ini, memindahkan berkas keluar dari folder cuma bisa lewat dialog —
 * dan naik satu tingkat adalah arah yang paling sering dipakai orang.
 */
function Crumb({
  id,
  label,
  current,
  onClick,
}: {
  id: string | null
  label: string
  current: boolean
  onClick: () => void
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: `crumb:${id ?? "root"}`,
    data: { folderId: id },
  })

  return (
    <button
      ref={setNodeRef}
      type="button"
      onClick={onClick}
      aria-current={current ? "page" : undefined}
      className={cn(
        "rounded-lg px-1.5 py-1 text-h3 outline-none focus-visible:ring-2 focus-visible:ring-ring",
        current
          ? "text-foreground"
          : "text-muted-foreground hover:text-primary-text",
        isOver && "bg-secondary text-primary-text"
      )}
    >
      {label}
    </button>
  )
}
