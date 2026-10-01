"use client"

import { useState, useSyncExternalStore } from "react"
import { useParams, usePathname, useRouter } from "next/navigation"
import { cn } from "cn"
import { toast } from "sonner"
import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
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
import { useFileUploadActions } from "@/components/dashboard/file-upload-provider"
import { FileRow } from "@/components/dashboard/file-row"
import { FileToolbar } from "@/components/dashboard/file-toolbar"
import { FileTrash } from "@/components/dashboard/file-trash"
import {
  useMoveFileSelection,
  useTrashFileSelection,
} from "@/hooks/use-file-selection"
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
  useUnshareAttachment,
} from "@/hooks/use-attachments"
import { useFolders, useMoveFolder, useTrashFolder } from "@/hooks/use-folders"
import type { AttachmentKind, AttachmentSort, Folder } from "@/lib/api/types"
import {
  childrenOf,
  descendantIds,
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
  const [selectedFolders, setSelectedFolders] = useState<Set<string>>(new Set())
  const [selecting, setSelecting] = useState(false)
  const [dialog, setDialog] = useState<FileDialog | null>(null)
  const [dragging, setDragging] = useState<Dragging | null>(null)
  const [dropping, setDropping] = useState(false)
  const [dropCount, setDropCount] = useState(0)
  const uploads = useFileUploadActions()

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
  const trashSelectionItems = useTrashFileSelection()
  const moveSelectionItems = useMoveFileSelection()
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
  const visibleFolders = new Set(subfolders.map((folder) => folder.id))
  const pickedFolders = new Set(
    [...selectedFolders].filter((id) => visibleFolders.has(id))
  )
  // Memilih folder sudah mencakup seluruh isinya. Hindari memindahkan atau
  // membuang anaknya dua kali ketika hasil pencarian menampilkan keduanya.
  const actionFolderIds = [...pickedFolders].filter(
    (id) =>
      !pathTo(all, id)
        .slice(0, -1)
        .some((ancestor) => pickedFolders.has(ancestor.id))
  )
  const actionFiles = list.filter(
    (file) =>
      picked.has(file.id) &&
      !pathTo(all, file.folderId).some((ancestor) =>
        pickedFolders.has(ancestor.id)
      )
  )
  const actionFileIds = actionFiles.map((file) => file.id)
  const selectedCount = picked.size + pickedFolders.size
  const selectionMode = selecting || selectedCount > 0

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 700, tolerance: 8 },
    })
  )

  function open(id: string | null) {
    setLimit(PAGE)
    clearSelection()
    router.push(filesFolderRoute(id))
  }

  function clearSelection() {
    setSelected(new Set())
    setSelectedFolders(new Set())
    setSelecting(false)
  }

  function select(id: string, additive: boolean) {
    setSelecting(true)
    setSelected((current) => {
      const next = additive ? new Set(current) : new Set<string>()
      if (additive && next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function selectFolder(folder: Folder) {
    setSelecting(true)
    setSelectedFolders((current) => {
      const next = new Set(current)
      if (next.has(folder.id)) next.delete(folder.id)
      else next.add(folder.id)
      return next
    })
  }

  /** Seret item terpilih untuk memindahkan seluruh pilihan. */
  function drop({ active, over }: DragEndEvent) {
    setDragging(null)

    const target = over?.data.current as { folderId: string | null } | undefined
    const dragged = active.data.current as Dragging | undefined

    if (!dragged || target === undefined) return

    const draggedIsSelected =
      dragged.type === "folder"
        ? pickedFolders.has(dragged.id)
        : picked.has(dragged.id)
    const selectedFolderIds = draggedIsSelected
      ? actionFolderIds
      : dragged.type === "folder"
        ? [dragged.id]
        : []
    const fileIds = draggedIsSelected
      ? actionFileIds
      : dragged.type === "file"
        ? [dragged.id]
        : []

    // Folder yang menjadi tujuan tidak ikut menjadi muatan. Ini umum terjadi
    // saat orang memilih folder bersama file, lalu melepas file di folder itu.
    if (dragged.type === "folder" && target.folderId === dragged.id) return
    const folderIds = selectedFolderIds.filter((id) => id !== target.folderId)
    if (!folderIds.length && !fileIds.length) return

    if (
      target.folderId &&
      folderIds.some(
        (id) =>
          id === target.folderId || descendantIds(all, id).has(target.folderId!)
      )
    ) {
      toast.info(
        t(
          "Folder tidak bisa dipindahkan ke dalam dirinya atau subfoldernya.",
          "A folder cannot be moved into itself or one of its subfolders."
        )
      )
      return
    }

    if (
      folderIds.every(
        (id) =>
          all.find((folder) => folder.id === id)?.parentId === target.folderId
      ) &&
      fileIds.every(
        (id) =>
          list.find((file) => file.id === id)?.folderId === target.folderId
      )
    )
      return

    if (draggedIsSelected) {
      moveSelectionItems.mutate(
        { fileIds, folderIds, targetId: target.folderId },
        { onSuccess: clearSelection }
      )
      return
    }

    if (dragged.type === "folder") {
      moveFolder.mutate({ id: dragged.id, parentId: target.folderId })

      return
    }

    moveFiles.mutate({ ids: fileIds, folderId: target.folderId })
  }

  function send(list: FileList | null) {
    if (list) uploads.add(list, folderId)
  }

  function trashSelection() {
    if (!selectedCount) return
    trashSelectionItems.mutate(
      { fileIds: actionFileIds, folderIds: actionFolderIds },
      { onSuccess: clearSelection }
    )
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
      selecting={selectionMode}
      onOpen={open}
      onSearch={(value) => {
        setSearch(value)
        setLimit(PAGE)
        clearSelection()
      }}
      onSort={(value) => {
        setSort(value)
        setLimit(PAGE)
        clearSelection()
      }}
      onKindChange={(value) => {
        setKind(value)
        setLimit(PAGE)
        clearSelection()
      }}
      onViewChange={changeView}
      onNewFolder={() => setDialog({ kind: "new-folder" })}
      onUpload={() => uploads.openPicker(folderId)}
      onToggleTrash={() => {
        clearSelection()
        router.push(inTrash ? ROUTES.files : ROUTES.filesTrash)
      }}
      onToggleSelection={() => {
        if (selectionMode) clearSelection()
        else setSelecting(true)
      }}
    />
  )

  if (inTrash) {
    return (
      <div className="flex flex-col gap-6">
        {toolbar}
        <FileTrash view={view} />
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

        <FileManagerStatus
          dropping={dropping}
          dropCount={dropCount}
          selectedCount={selectedCount}
          selectedFiles={picked.size}
          selectedFolders={pickedFolders.size}
          selecting={selectionMode}
          deleting={trashSelectionItems.isPending}
          onClearSelection={clearSelection}
          onMoveSelection={() => {
            if (!selectedCount) return
            const parents = [
              ...actionFiles.map((file) => file.folderId),
              ...subfolders
                .filter((folder) => actionFolderIds.includes(folder.id))
                .map((folder) => folder.parentId),
            ]
            const firstFolder = parents[0]
            setDialog({
              kind: "move-selection",
              fileIds: actionFileIds,
              folderIds: actionFolderIds,
              currentParentId: parents.every((parent) => parent === firstFolder)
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
                selected={pickedFolders.has(folder.id)}
                selecting={selectionMode}
                onSelect={selectFolder}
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
                  selecting={selectionMode}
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

      <DragOverlay dropAnimation={null}>
        {dragging ? (
          <DragGhost
            dragging={dragging}
            folders={all}
            files={list}
            selectedFolders={subfolders.filter((folder) =>
              pickedFolders.has(folder.id)
            )}
            selectedFiles={list.filter((file) => picked.has(file.id))}
          />
        ) : null}
      </DragOverlay>

      {dialog ? (
        <FileManagerDialogs
          dialog={dialog}
          folders={all}
          folderId={folderId}
          onClose={() => setDialog(null)}
          onMoved={clearSelection}
        />
      ) : null}
    </DndContext>
  )
}
