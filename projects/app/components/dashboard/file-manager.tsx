"use client"

import { useRef, useState, useSyncExternalStore } from "react"
import { useParams, usePathname, useRouter } from "next/navigation"
import { cn } from "cn"
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  pointerWithin,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core"
import { useI18n } from "@/components/locale-provider"
import { DragGhost, type Dragging } from "@/components/dashboard/drag-ghost"
import { FileEmpty } from "@/components/dashboard/file-empty"
import { FileManagerStatus } from "@/components/dashboard/file-manager-status"
import { FileUploadPanel } from "@/components/dashboard/file-upload-panel"
import { useFileUploads } from "@/components/dashboard/use-file-uploads"
import { FileRow } from "@/components/dashboard/file-row"
import { FileToolbar } from "@/components/dashboard/file-toolbar"
import { FileTrash } from "@/components/dashboard/file-trash"
import {
  FileManagerDialogs,
  type FileDialog,
} from "@/components/dashboard/file-manager-dialogs"
import { FolderTile } from "@/components/dashboard/folder-tile"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import {
  useAttachments,
  useMoveAttachments,
  useShareAttachment,
  useTrashAttachment,
  useTrashAttachments,
  useUnshareAttachment,
} from "@/hooks/use-attachments"
import { useFolders, useMoveFolder, useTrashFolder } from "@/hooks/use-folders"
import type { AttachmentKind, AttachmentSort, Folder } from "@/lib/api/types"
import {
  childrenOf,
  folderName,
  matchesSearch,
  pathTo,
  type FileViewMode,
} from "@/lib/files"
import { ROUTES, filesFolderRoute } from "@/lib/routes"

const PAGE = 30
const VIEW_STORAGE_KEY = "satsy:file-view"
const VIEW_CHANGE_EVENT = "satsy:file-view-change"

function readFileView(): FileViewMode {
  const saved = window.localStorage.getItem(VIEW_STORAGE_KEY)

  return saved === "list" ? "list" : "grid"
}

function subscribeFileView(onChange: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === VIEW_STORAGE_KEY) onChange()
  }

  window.addEventListener("storage", onStorage)
  window.addEventListener(VIEW_CHANGE_EVENT, onChange)

  return () => {
    window.removeEventListener("storage", onStorage)
    window.removeEventListener(VIEW_CHANGE_EVENT, onChange)
  }
}

export function FileManager({ canUpload }: { canUpload: boolean }) {
  const { locale, t } = useI18n()
  const router = useRouter()
  const pathname = usePathname()
  // Folder yang dibuka hidup di rute, bukan di state: tombol kembali,
  // muat ulang, dan tautan yang disalin semuanya harus mendarat di sini.
  const params = useParams<{ folderId?: string }>()
  const folderId = params.folderId ?? null
  const inTrash = pathname === ROUTES.filesTrash

  const [search, setSearch] = useState("")
  const [sort, setSort] = useState<AttachmentSort>("newest")
  const [kind, setKind] = useState<AttachmentKind | "all">("all")
  const view = useSyncExternalStore<FileViewMode>(
    subscribeFileView,
    readFileView,
    () => "grid"
  )
  const [limit, setLimit] = useState(PAGE)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [dialog, setDialog] = useState<FileDialog | null>(null)
  const [dragging, setDragging] = useState<Dragging | null>(null)
  const [dropping, setDropping] = useState(false)
  const [dropCount, setDropCount] = useState(0)
  const picker = useRef<HTMLInputElement>(null)
  const uploads = useFileUploads()

  const folders = useFolders()
  const files = useAttachments({
    ...(folderId ? { folderId } : {}),
    ...(kind !== "all" ? { kind } : {}),
    ...(search.trim() ? { search: search.trim() } : {}),
    sort,
    limit,
  })
  const moveFiles = useMoveAttachments()
  const moveFolder = useMoveFolder()
  const trashFolder = useTrashFolder()
  const trashFile = useTrashAttachment()
  const trashFiles = useTrashAttachments()
  const share = useShareAttachment()
  const unshare = useUnshareAttachment()

  const all = folders.data?.folders ?? []
  const path = pathTo(all, folderId)
  const term = search.trim()
  // Mencari juga mencari folder. Menyembunyikannya saat orang mengetik nama
  // folder adalah cara tercepat membuat pencarian terasa rusak.
  const subfolders = term
    ? all.filter((folder) => matchesSearch(folderName(folder, locale), term))
    : childrenOf(all, folderId)

  const list = files.data?.attachments ?? []
  // Pilihan disaring terhadap yang benar-benar tampil, bukan dibersihkan lewat
  // efek: berpindah folder dengan tombol kembali peramban tidak melewati
  // `open()`, dan pilihan yang tertinggal akan menghitung berkas yang sudah
  // tidak ada di layar.
  const visible = new Set(list.map((file) => file.id))
  const picked = new Set([...selected].filter((id) => visible.has(id)))

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } })
  )

  function open(id: string | null) {
    setLimit(PAGE)
    router.push(filesFolderRoute(id))
  }

  function select(id: string, additive: boolean) {
    setSelected((current) => {
      const next = additive ? new Set(current) : new Set<string>()
      if (additive && next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  /** Menjatuhkan berkas yang ikut terpilih memindahkan seluruh pilihan. */
  function drop({ active, over }: DragEndEvent) {
    setDragging(null)

    const target = over?.data.current as { folderId: string | null } | undefined
    const dragged = active.data.current as Dragging | undefined

    if (!dragged || target === undefined) return
    if (target.folderId === dragged.id) return

    if (dragged.type === "folder") {
      moveFolder.mutate({ id: dragged.id, parentId: target.folderId })

      return
    }

    const ids = picked.has(dragged.id) ? [...picked] : [dragged.id]

    moveFiles.mutate({ ids, folderId: target.folderId })
    setSelected(new Set())
  }

  function send(list: FileList | null) {
    if (list) uploads.add(list, folderId)
  }

  function trashSelection() {
    const ids = [...picked]
    if (!ids.length) return
    trashFiles.mutate(ids, { onSuccess: () => setSelected(new Set()) })
  }

  function changeView(next: FileViewMode) {
    window.localStorage.setItem(VIEW_STORAGE_KEY, next)
    window.dispatchEvent(new Event(VIEW_CHANGE_EVENT))
  }

  const empty = subfolders.length === 0 && list.length === 0
  const toolbar = (
    <FileToolbar
      path={path}
      search={search}
      sort={sort}
      kind={kind}
      view={view}
      inTrash={inTrash}
      canUpload={canUpload}
      onOpen={open}
      onSearch={(value) => {
        setSearch(value)
        setLimit(PAGE)
      }}
      onSort={(value) => {
        setSort(value)
        setLimit(PAGE)
      }}
      onKindChange={(value) => {
        setKind(value)
        setLimit(PAGE)
      }}
      onViewChange={changeView}
      onNewFolder={() => setDialog({ kind: "new-folder" })}
      onUpload={() => picker.current?.click()}
      onToggleTrash={() =>
        router.push(inTrash ? ROUTES.files : ROUTES.filesTrash)
      }
    />
  )

  if (inTrash) {
    return (
      <div className="flex flex-col gap-6">
        {toolbar}
        <FileTrash view={view} />
        <input
          ref={picker}
          type="file"
          multiple
          hidden
          onChange={(event) => {
            send(event.target.files)
            event.target.value = ""
          }}
        />
        <FileUploadPanel
          uploads={uploads.uploads}
          onAdd={() => picker.current?.click()}
          onPause={uploads.pause}
          onResume={uploads.resume}
          onCancel={uploads.cancel}
          onClearFinished={uploads.clearFinished}
        />
      </div>
    )
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      onDragStart={({ active }: DragStartEvent) =>
        setDragging((active.data.current as Dragging) ?? null)
      }
      onDragCancel={() => setDragging(null)}
      onDragEnd={drop}
    >
      <div
        className="flex flex-col gap-6"
        onDragOver={(event) => {
          // Menyeret teks atau tautan bukan unggahan; hanya seretan yang
          // benar-benar membawa berkas yang memunculkan sasaran jatuhnya.
          if (!canUpload || !event.dataTransfer.types.includes("Files")) return
          event.preventDefault()
          setDropping(true)
          setDropCount(
            Array.from(event.dataTransfer.items).filter(
              (item) => item.kind === "file"
            ).length
          )
        }}
        onDragLeave={(event) => {
          if (event.currentTarget.contains(event.relatedTarget as Node)) return
          setDropping(false)
          setDropCount(0)
        }}
        onDrop={(event) => {
          if (!canUpload) return
          event.preventDefault()
          setDropping(false)
          setDropCount(0)
          send(event.dataTransfer.files)
        }}
      >
        {toolbar}

        <input
          ref={picker}
          type="file"
          multiple
          hidden
          onChange={(event) => {
            send(event.target.files)
            event.target.value = ""
          }}
        />

        <FileManagerStatus
          dropping={dropping}
          dropCount={dropCount}
          selectedCount={picked.size}
          deleting={trashFiles.isPending}
          onClearSelection={() => setSelected(new Set())}
          onMoveSelection={() => {
            const chosen = list.filter((file) => picked.has(file.id))
            const firstFolder = chosen[0]?.folderId
            setDialog({
              kind: "move-files",
              ids: [...picked],
              currentParentId: chosen.every(
                (file) => file.folderId === firstFolder
              )
                ? firstFolder
                : undefined,
            })
          }}
          onTrashSelection={trashSelection}
        />

        {subfolders.length > 0 ? (
          <div
            className={cn(
              "grid gap-3",
              view === "grid"
                ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
                : "grid-cols-1"
            )}
          >
            {subfolders.map((folder) => (
              <FolderTile
                key={folder.id}
                folder={folder}
                view={view}
                actions={{
                  onOpen: (next: Folder) => open(next.id),
                  onRename: (next) =>
                    setDialog({ kind: "rename-folder", folder: next }),
                  onMove: (next) =>
                    setDialog({ kind: "move-folder", folder: next }),
                  onTrash: (next) => trashFolder.mutate(next.id),
                }}
              />
            ))}
          </div>
        ) : null}

        {files.isPending || folders.isPending ? (
          <ul
            className={cn(
              "grid gap-3",
              view === "grid"
                ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
                : "grid-cols-1"
            )}
            aria-busy="true"
          >
            {[0, 1, 2].map((row) => (
              <li key={row}>
                <Skeleton
                  className={cn(
                    "rounded-card w-full",
                    view === "grid" ? "h-64" : "h-24"
                  )}
                />
              </li>
            ))}
          </ul>
        ) : files.isError ? (
          <p className="text-body text-destructive-text">
            {t(
              "Daftar file belum bisa diambil. Muat ulang halaman ini.",
              "Files could not be loaded. Reload this page."
            )}
          </p>
        ) : empty ? (
          <FileEmpty searching={term.length > 0} />
        ) : (
          <>
            {!folderId ? (
              <div className="flex flex-col gap-0.5">
                <h2 className="text-label text-foreground">
                  {t("Semua file", "All files")}
                </h2>
                <p className="text-caption text-muted-foreground">
                  {t(
                    "Termasuk file dari folder lain, sesuai urutan dan filter di atas. Lokasinya tertera di tiap file.",
                    "Includes files from other folders, using the sort and filter above. Each file shows its location."
                  )}
                </p>
              </div>
            ) : null}
            <ul
              className={cn(
                "grid gap-3",
                view === "grid"
                  ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
                  : "grid-cols-1"
              )}
            >
              {list.map((file) => (
                <FileRow
                  key={file.id}
                  file={file}
                  view={view}
                  selected={picked.has(file.id)}
                  location={
                    file.folderId && file.folderId !== folderId
                      ? pathTo(all, file.folderId)
                          .map((part) => folderName(part, locale))
                          .join(" / ") || t("Folder lain", "Another folder")
                      : null
                  }
                  onSelect={select}
                  actions={{
                    onRename: (next) =>
                      setDialog({ kind: "rename-file", file: next }),
                    onMove: (next) =>
                      setDialog({ kind: "move-file", file: next }),
                    onShare: (next) => share.mutate(next.id),
                    onUnshare: (next) => unshare.mutate(next.id),
                    onTrash: (next) => trashFile.mutate(next.id),
                    onOpenFolder: (next) => open(next.folderId),
                  }}
                />
              ))}
            </ul>

            {list.length < (files.data?.total ?? 0) ? (
              <div className="flex justify-center">
                <Button
                  variant="outlined"
                  onClick={() => setLimit((current) => current + PAGE)}
                >
                  {t("Muat lebih banyak", "Load more")}
                </Button>
              </div>
            ) : null}
          </>
        )}
      </div>

      <FileUploadPanel
        uploads={uploads.uploads}
        onAdd={() => picker.current?.click()}
        onPause={uploads.pause}
        onResume={uploads.resume}
        onCancel={uploads.cancel}
        onClearFinished={uploads.clearFinished}
      />

      <DragOverlay dropAnimation={null}>
        {dragging ? (
          <DragGhost
            dragging={dragging}
            folders={all}
            files={list}
            view={view}
            count={
              dragging.type === "file" && picked.has(dragging.id)
                ? picked.size
                : 1
            }
            selectedFiles={
              dragging.type === "file" && picked.has(dragging.id)
                ? list.filter((file) => picked.has(file.id))
                : []
            }
          />
        ) : null}
      </DragOverlay>

      {dialog ? (
        <FileManagerDialogs
          dialog={dialog}
          folders={all}
          folderId={folderId}
          onClose={() => setDialog(null)}
          onMoved={() => setSelected(new Set())}
        />
      ) : null}
    </DndContext>
  )
}
