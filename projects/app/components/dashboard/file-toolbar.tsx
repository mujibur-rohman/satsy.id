"use client"

import { UnstyledButton, Select } from "@mantine/core"

import { WorkspaceFilters } from "./workspace-filters"
import { useDroppable } from "@dnd-kit/core"
import { cn } from "cn"
import {
  ChevronRightIcon,
  FolderPlusIcon,
  Grid2X2Icon,
  HardDriveIcon,
  ArrowDownUpIcon,
  FilterIcon,
  ListIcon,
  SearchIcon,
  ListChecksIcon,
  MoreHorizontalIcon,
  Trash2Icon,
  UploadIcon,
} from "lucide-react"

import { useI18n } from "@/components/locale-provider"
import {
  Button,
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/mantine/primitives"
import type { AttachmentKind, AttachmentSort, Folder } from "@/lib/api/types"
import {
  ToggleGroup,
  ToggleGroupItem,
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/mantine/overlays"
import { folderName, type FileViewMode } from "@/lib/files"

const SORTS: { value: AttachmentSort; label: [string, string] }[] = [
  { value: "newest", label: ["Terbaru", "Newest"] },
  { value: "oldest", label: ["Terlama", "Oldest"] },
  { value: "name", label: ["Nama", "Name"] },
  { value: "largest", label: ["Terbesar", "Largest"] },
]
const KINDS: { value: AttachmentKind | "all"; label: [string, string] }[] = [
  { value: "all", label: ["Semua", "All"] },
  { value: "image", label: ["Foto", "Photos"] },
  { value: "document", label: ["Dokumen", "Documents"] },
  { value: "audio", label: ["Audio", "Audio"] },
  { value: "link", label: ["Tautan", "Links"] },
]

export function FileToolbar({
  path,
  search,
  sort,
  kind,
  view,
  inTrash,
  canUpload,
  selecting,
  onOpen,
  onSearch,
  onSort,
  onKindChange,
  onViewChange,
  onNewFolder,
  onUpload,
  onToggleTrash,
  onToggleSelection,
}: {
  path: Folder[]
  search: string
  sort: AttachmentSort
  kind: AttachmentKind | "all"
  view: FileViewMode
  inTrash: boolean
  canUpload: boolean
  selecting: boolean
  onOpen: (id: string | null) => void
  onSearch: (value: string) => void
  onSort: (value: AttachmentSort) => void
  onKindChange: (value: AttachmentKind | "all") => void
  onViewChange: (value: FileViewMode) => void
  onNewFolder: () => void
  onUpload: () => void
  onToggleTrash: () => void
  onToggleSelection: () => void
}) {
  const { t } = useI18n()

  return (
    <div className="workspace-file-toolbar flex min-w-0 flex-col gap-4">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <h1 className="text-h1 text-foreground">{t("File", "Files")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {t(
              "File dan foto dari chat, tersimpan rapi.",
              "Files and photos from your chats, neatly organized."
            )}
          </p>
        </div>
        <div className="flex items-center gap-2 lg:justify-end">
          {inTrash ? (
            <Button variant="outlined" onClick={onToggleTrash}>
              <HardDriveIcon data-icon="inline-start" />
              {t("Kembali ke file", "Back to files")}
            </Button>
          ) : (
            <>
              <Button variant="outlined" onClick={onNewFolder}>
                <FolderPlusIcon data-icon="inline-start" />
                {t("Folder baru", "New folder")}
              </Button>
              {canUpload && (
                <Button onClick={onUpload}>
                  <UploadIcon data-icon="inline-start" />
                  {t("Unggah", "Upload")}
                </Button>
              )}
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant="text"
                      color="default-gray"
                      iconOnly
                      aria-label={t("Opsi file", "File options")}
                    />
                  }
                >
                  <MoreHorizontalIcon />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={onToggleTrash}>
                    <Trash2Icon />
                    {t("Sampah", "Trash")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          )}
        </div>
      </div>

      <Breadcrumb path={path} inTrash={inTrash} onOpen={onOpen} />

      {!inTrash && (
        <div className="workspace-file-controls">
          <InputGroup className="workspace-file-search">
            <InputGroupAddon>
              <SearchIcon />
            </InputGroupAddon>
            <InputGroupInput
              value={search}
              onChange={(event) => onSearch(event.target.value)}
              aria-label={t("Cari file", "Search files")}
              placeholder={t(
                "Cari nama file atau isinya…",
                "Search filenames or contents…"
              )}
            />
          </InputGroup>
          <div className="workspace-file-display">
            <Button
              variant={selecting ? "light" : "outlined"}
              aria-pressed={selecting}
              onClick={onToggleSelection}
            >
              <ListChecksIcon data-icon="inline-start" />
              {selecting
                ? t("Selesai memilih", "Done selecting")
                : t("Pilih", "Select")}
            </Button>
            <ToggleGroup
              value={[view]}
              onValueChange={(value) =>
                value[0] && onViewChange(value[0] as FileViewMode)
              }
              variant="outline"
              size="sm"
              spacing={0}
              aria-label={t("Pilih tampilan file", "Choose file view")}
              className="workspace-file-view"
            >
              <ToggleGroupItem
                value="grid"
                aria-label={t("Tampilan grid", "Grid view")}
              >
                <Grid2X2Icon />
              </ToggleGroupItem>
              <ToggleGroupItem
                value="list"
                aria-label={t("Tampilan daftar", "List view")}
              >
                <ListIcon />
              </ToggleGroupItem>
            </ToggleGroup>
          </div>
          <WorkspaceFilters
            count={Number(sort !== "newest") + Number(kind !== "all")}
          >
            <Select
              value={sort}
              data={SORTS.map((option) => ({
                value: option.value,
                label: t(...option.label),
              }))}
              onChange={(value) => value && onSort(value as AttachmentSort)}
              allowDeselect={false}
              leftSection={<ArrowDownUpIcon size={16} />}
              aria-label={t("Urutkan", "Sort")}
            />
            <Select
              value={kind}
              data={KINDS.map((option) => ({
                value: option.value,
                label: t(...option.label),
              }))}
              onChange={(value) =>
                value && onKindChange(value as AttachmentKind | "all")
              }
              allowDeselect={false}
              leftSection={<FilterIcon size={16} />}
              aria-label={t("Filter jenis file", "Filter file type")}
            />
          </WorkspaceFilters>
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
    <UnstyledButton
      ref={setNodeRef}
      type="button"
      onClick={onClick}
      aria-current={current ? "page" : undefined}
      className={cn(
        "rounded-lg px-1.5 py-1 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring",
        current
          ? "text-foreground"
          : "text-muted-foreground hover:text-primary-text",
        isOver && "bg-secondary text-primary-text"
      )}
    >
      {label}
    </UnstyledButton>
  )
}
