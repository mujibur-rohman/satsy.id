"use client"

import { useDeferredValue, useMemo, useRef, useState } from "react"
import {
  CircleDashedIcon,
  CircleIcon,
  PlusIcon,
  SearchIcon,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Skeleton } from "@/components/ui/skeleton"
import { useItems, useReorderTasks } from "@/hooks/use-items"
import { useSession } from "@/hooks/use-session"
import type { Item, TaskBoardMove, TaskBoardStatus } from "@/lib/api/types"
import { cn } from "@/lib/utils"
import { TaskCard } from "./task-card"
import { TaskEditor } from "./task-editor"

const columns: {
  status: TaskBoardStatus
  title: string
  description: string
}[] = [
  {
    status: "active",
    title: "Belum dimulai",
    description: "Siap dikerjakan berikutnya",
  },
  {
    status: "in_progress",
    title: "Dikerjakan",
    description: "Sedang kamu fokuskan",
  },
  { status: "done", title: "Selesai", description: "Sudah dituntaskan" },
]

export function TasksView() {
  const { user } = useSession()
  const zone = user?.timezone ?? "Asia/Jakarta"
  const query = useItems({
    kind: ["task"],
    status: columns.map((column) => column.status),
    limit: 200,
  })
  const reorder = useReorderTasks()
  const serverCards = useMemo(
    () =>
      [...(query.data?.items ?? [])].sort(
        (a, b) =>
          a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt)
      ),
    [query.data?.items]
  )
  const [board, setBoard] = useState<{
    version: number
    cards: Item[]
  } | null>(null)
  const cards =
    board?.version === query.dataUpdatedAt ? board.cards : serverCards
  const cardsRef = useRef<Item[]>([])
  const snapshotRef = useRef<Item[]>([])
  const draggingRef = useRef<string | null>(null)
  const dropRef = useRef<{
    status: TaskBoardStatus
    beforeId?: string
  } | null>(null)
  const [dragging, setDragging] = useState<string | null>(null)
  const [dropTarget, setDropTarget] = useState<TaskBoardStatus | null>(null)
  const [announcement, setAnnouncement] = useState("")
  const [search, setSearch] = useState("")
  const deferredSearch = useDeferredValue(
    search.trim().toLocaleLowerCase("id-ID")
  )
  const [editing, setEditing] = useState<Item | "new" | null>(null)

  const visible = cards.filter(
    (item) =>
      !deferredSearch ||
      `${item.title} ${item.body ?? ""}`
        .toLocaleLowerCase("id-ID")
        .includes(deferredSearch)
  )

  function previewMove(id: string, status: TaskBoardStatus, beforeId?: string) {
    const next = moveCard(cardsRef.current, id, status, beforeId)
    cardsRef.current = next
    setBoard({ version: query.dataUpdatedAt, cards: next })
    return next
  }

  async function persist(next: Item[], fallback: Item[]) {
    try {
      await reorder.mutateAsync(toMoves(next))
    } catch {
      cardsRef.current = fallback
      setBoard({ version: query.dataUpdatedAt, cards: fallback })
    }
  }

  function moveFromMenu(id: string, status: TaskBoardStatus) {
    const fallback = cards
    cardsRef.current = cards
    const next = previewMove(id, status)
    const task = next.find((item) => item.id === id)
    setAnnouncement(
      `${task?.title ?? "Tugas"} dipindahkan ke ${columns.find((column) => column.status === status)?.title}`
    )
    void persist(next, fallback)
  }

  function pointerStart(event: React.PointerEvent, id: string) {
    if (deferredSearch || reorder.isPending) return
    event.currentTarget.setPointerCapture(event.pointerId)
    cardsRef.current = cards
    snapshotRef.current = cards
    draggingRef.current = id
    dropRef.current = null
    setDragging(id)
    setDropTarget(null)
  }

  function pointerMove(event: React.PointerEvent, id: string) {
    if (draggingRef.current !== id) return
    const target = document.elementFromPoint(event.clientX, event.clientY)
    const column = target?.closest<HTMLElement>("[data-board-column]")
    const status = column?.dataset.boardColumn as TaskBoardStatus | undefined
    if (!status) return
    const beforeId =
      target?.closest<HTMLElement>("[data-card-id]")?.dataset.cardId
    if (beforeId === id) return
    dropRef.current = { status, beforeId }
    setDropTarget(status)
  }

  function pointerEnd(event: React.PointerEvent, id: string) {
    if (draggingRef.current !== id) return
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId)
    const drop = dropRef.current
    const next = drop
      ? previewMove(id, drop.status, drop.beforeId)
      : cardsRef.current
    const task = next.find((item) => item.id === id)
    draggingRef.current = null
    dropRef.current = null
    setDragging(null)
    setDropTarget(null)
    setAnnouncement(
      `${task?.title ?? "Tugas"} dipindahkan ke ${columns.find((column) => column.status === task?.status)?.title}`
    )
    void persist(next, snapshotRef.current)
  }

  return (
    <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="text-h1">Manajemen Tugas</h1>
          <p className="text-muted-foreground">
            Geser tugas mengikuti alur kerjamu.
          </p>
        </div>
        <Button
          className="min-h-12 w-full sm:w-auto"
          onClick={() => setEditing("new")}
        >
          <PlusIcon data-icon="inline-start" />
          Tambah tugas
        </Button>
      </header>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <InputGroup className="min-h-12 w-full sm:max-w-sm">
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
          <InputGroupInput
            aria-label="Cari tugas"
            placeholder="Cari tugas…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </InputGroup>
        <p className="text-sm text-muted-foreground">
          {query.data?.total ?? 0} tugas · Pegang ikon untuk menggeser
        </p>
      </div>
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>
      {query.isPending ? (
        <div className="grid gap-4 md:grid-cols-3">
          {columns.map((column) => (
            <Skeleton key={column.status} className="h-96 rounded-2xl" />
          ))}
        </div>
      ) : query.isError ? (
        <div className="rounded-2xl border border-border bg-card p-8 text-center">
          <p className="text-destructive-text">
            Papan tugas belum bisa dimuat.
          </p>
          <Button
            variant="outline"
            className="mt-4 min-h-11"
            onClick={() => void query.refetch()}
          >
            Coba lagi
          </Button>
        </div>
      ) : (
        <div className="grid items-start gap-4 md:grid-cols-3">
          {columns.map((column) => {
            const items = visible.filter(
              (item) => item.status === column.status
            )
            return (
              <section
                key={column.status}
                data-board-column={column.status}
                className={cn(
                  "min-h-64 rounded-2xl bg-muted/60 p-3 transition-[box-shadow,background-color] sm:p-4",
                  dragging &&
                    dropTarget === column.status &&
                    "bg-primary/10 ring-2 ring-primary"
                )}
                aria-labelledby={`column-${column.status}`}
              >
                <div className="mb-4 flex items-start gap-3">
                  <span className="mt-1 flex size-8 items-center justify-center rounded-lg bg-background">
                    {column.status === "done" ? (
                      <CircleIcon className="size-4 fill-current text-primary-text" />
                    ) : (
                      <CircleDashedIcon className="size-4 text-muted-foreground" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2
                      id={`column-${column.status}`}
                      className="font-heading font-semibold"
                    >
                      {column.title}
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      {column.description}
                    </p>
                  </div>
                  <span className="rounded-full bg-background px-2 py-1 text-xs tabular-nums">
                    {items.length}
                  </span>
                </div>
                <div className="flex min-h-28 flex-col gap-3">
                  {items.map((item) => (
                    <TaskCard
                      key={item.id}
                      item={item}
                      zone={zone}
                      dragging={dragging === item.id}
                      onPointerStart={pointerStart}
                      onPointerMove={pointerMove}
                      onPointerEnd={pointerEnd}
                      onMove={moveFromMenu}
                      onEdit={setEditing}
                    />
                  ))}
                  {!items.length && (
                    <Empty className="border border-dashed border-border py-8">
                      <EmptyHeader>
                        <EmptyMedia variant="icon">
                          <CircleDashedIcon />
                        </EmptyMedia>
                        <EmptyTitle>
                          {deferredSearch
                            ? "Tidak ada yang cocok"
                            : "Kolom masih kosong"}
                        </EmptyTitle>
                        <EmptyDescription>
                          {deferredSearch
                            ? "Coba kata kunci lain."
                            : "Geser tugas ke sini."}
                        </EmptyDescription>
                      </EmptyHeader>
                      {column.status === "active" && !deferredSearch && (
                        <EmptyContent>
                          <Button
                            variant="outline"
                            className="min-h-11"
                            onClick={() => setEditing("new")}
                          >
                            Tambah tugas
                          </Button>
                        </EmptyContent>
                      )}
                    </Empty>
                  )}
                </div>
              </section>
            )
          })}
        </div>
      )}
      {editing && (
        <TaskEditor
          key={editing === "new" ? "new" : editing.id}
          item={editing === "new" ? undefined : editing}
          zone={zone}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  )
}

function moveCard(
  cards: Item[],
  id: string,
  status: TaskBoardStatus,
  beforeId?: string
) {
  const card = cards.find((item) => item.id === id)
  if (!card) return cards
  const without = cards.filter((item) => item.id !== id)
  const moved = { ...card, status }
  if (!beforeId) return [...without, moved]
  const index = without.findIndex((item) => item.id === beforeId)
  if (index < 0) return [...without, moved]
  return [...without.slice(0, index), moved, ...without.slice(index)]
}

function toMoves(cards: Item[]): TaskBoardMove[] {
  return columns.flatMap((column) =>
    cards
      .filter((item) => item.status === column.status)
      .map((item, sortOrder) => ({
        id: item.id,
        status: column.status,
        sortOrder,
      }))
  )
}
