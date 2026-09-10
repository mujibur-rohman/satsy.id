"use client"

import {
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type ComponentProps,
} from "react"
import { useQuery } from "@tanstack/react-query"
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  useDroppable,
  pointerWithin,
  rectIntersection,
  closestCenter,
  type DragEndEvent,
  type CollisionDetection,
} from "@dnd-kit/core"
import {
  SortableContext,
  useSortable,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import {
  CalendarDaysIcon,
  Columns3Icon,
  ListTodoIcon,
  PlusIcon,
  SearchIcon,
  GripVerticalIcon,
  RefreshCwIcon,
} from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs"
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Empty, EmptyHeader, EmptyDescription } from "@/components/ui/empty"
import { useReorderTasks } from "@/hooks/use-items"
import { useSession } from "@/hooks/use-session"
import { useI18n } from "@/components/locale-provider"
import type { Item, TaskBoardStatus } from "@/lib/api/types"
import { queryKeys } from "@/lib/query/keys"
import { loadTasks } from "@/lib/query/tasks"
import { taskStatuses, moveTask, changedTaskMoves } from "@/lib/task-board"
import { cn } from "@/lib/utils"
import { TaskCard, priorityLabel } from "./task-card"
import { TaskEditor } from "./task-editor"
import { AgendaError, AgendaLoading } from "./agenda-feedback"
import { TaskCalendar } from "./task-calendar"
import { TaskInsights } from "./task-insights"

const titles = {
  active: ["Belum dimulai", "Not started"],
  in_progress: ["Dikerjakan", "In progress"],
  done: ["Selesai", "Done"],
} as const
const descriptions = {
  active: ["Siap dikerjakan berikutnya", "Ready for the next step"],
  in_progress: ["Sedang kamu fokuskan", "Your current focus"],
  done: ["Sudah dituntaskan", "Work you have completed"],
} as const
const boardCollision: CollisionDetection = (args) => {
  const hits = args.pointerCoordinates
    ? pointerWithin(args)
    : rectIntersection(args)
  if (!hits.length) return args.pointerCoordinates ? [] : closestCenter(args)
  const card = hits.find(
    (hit) => !taskStatuses.includes(hit.id as TaskBoardStatus)
  )
  return card ? [card] : hits.slice(0, 1)
}

export function TasksView() {
  const { locale, t } = useI18n()
  const { user } = useSession()
  const zone = user?.timezone ?? "Asia/Jakarta"
  const query = useQuery({
    queryKey: [...queryKeys.items.lists(), "task-workspace", user?.id],
    queryFn: loadTasks,
    enabled: !!user,
  })
  const reorder = useReorderTasks()
  const [optimistic, setOptimistic] = useState<Item[] | null>(null)
  const server = useMemo(
    () =>
      [...(query.data?.items ?? [])].sort(
        (a, b) =>
          a.sortOrder - b.sortOrder ||
          a.createdAt.localeCompare(b.createdAt) ||
          a.id.localeCompare(b.id)
      ),
    [query.data]
  )
  const cards = optimistic ?? server
  const lock = useRef(false)
  const snapshot = useRef<Item[]>([])
  const [dragging, setDragging] = useState<Item | null>(null)
  const [search, setSearch] = useState("")
  const searchRef = useRef<HTMLInputElement>(null)
  const deferredSearch = useDeferredValue(
    search.trim().toLocaleLowerCase(locale)
  )
  const [priority, setPriority] = useState("all")
  const [tag, setTag] = useState("all")
  const [sort, setSort] = useState("manual")
  const [view, setView] = useState("board")
  const [editing, setEditing] = useState<Item | "new" | null>(null)
  const [announcement, setAnnouncement] = useState("")
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )
  const busy = reorder.isPending || !!optimistic
  const tags = [...new Set(cards.flatMap((item) => item.tags))].sort()
  const visible = cards
    .filter(
      (item) =>
        (!deferredSearch ||
          `${item.title} ${item.body ?? ""} ${item.tags.join(" ")}`
            .toLocaleLowerCase(locale)
            .includes(deferredSearch)) &&
        (priority === "all" || (item.priority ?? 3) === Number(priority)) &&
        (tag === "all" || item.tags.includes(tag))
    )
    .sort((a, b) =>
      sort === "due"
        ? (a.dueAt ?? "9999").localeCompare(b.dueAt ?? "9999")
        : sort === "priority"
          ? (a.priority ?? 3) - (b.priority ?? 3) || a.sortOrder - b.sortOrder
          : a.sortOrder - b.sortOrder
    )
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (
        (event.metaKey || event.ctrlKey) &&
        event.key.toLowerCase() === "f" &&
        !document.querySelector('[role="dialog"]')
      ) {
        event.preventDefault()
        searchRef.current?.focus()
      }
    }
    window.addEventListener("keydown", shortcut)
    return () => window.removeEventListener("keydown", shortcut)
  }, [])
  async function persist(before: Item[], next: Item[]) {
    if (lock.current) return
    const moves = changedTaskMoves(before, next)
    if (!moves.length) return
    if (moves.length > 600) {
      toast.error(
        t(
          "Perubahan terlalu besar. Pindahkan tugas lebih dekat ke posisi asal.",
          "This move affects too many tasks. Try a nearer position."
        )
      )
      return
    }
    lock.current = true
    setOptimistic(next)
    try {
      await reorder.mutateAsync(moves)
      setAnnouncement(
        t("Status dan urutan tugas tersimpan.", "Task status and order saved.")
      )
    } catch {
      setAnnouncement(
        t(
          "Gagal menyimpan. Posisi tugas dikembalikan.",
          "Save failed. Task position restored."
        )
      )
    } finally {
      setOptimistic(null)
      lock.current = false
    }
  }
  function move(id: string, status: TaskBoardStatus) {
    if (busy || dragging) return
    void persist(cards, moveTask(cards, id, status))
  }
  function drop({ active, over }: DragEndEvent) {
    setDragging(null)
    if (!over || over.id === active.id) return
    const before = snapshot.current
    const target = before.find((item) => item.id === over.id)
    const status = target?.status ?? over.id
    if (!taskStatuses.includes(status as TaskBoardStatus)) return
    const source = before.find((item) => item.id === active.id)
    const after =
      !!target &&
      !!source &&
      source.status === status &&
      before.indexOf(source) < before.indexOf(target)
    void persist(
      before,
      moveTask(
        before,
        String(active.id),
        status as TaskBoardStatus,
        target?.id,
        after
      )
    )
  }
  const cardProps = {
    zone,
    onMove: move,
    onEdit: setEditing,
    disabled: busy || !!dragging,
  }
  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-7">
      <Tabs
        value={view}
        onValueChange={(value) => {
          if (!dragging) setView(String(value))
        }}
        className="gap-7"
      >
        <header className="flex flex-wrap items-start justify-between gap-5">
          <div className="flex max-w-xl flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary">
                {t("Ruang pribadi", "Personal workspace")}
              </Badge>
              <span className="text-xs text-muted-foreground">
                {query.dataUpdatedAt
                  ? t("Diperbarui", "Updated") +
                    " " +
                    new Date(query.dataUpdatedAt).toLocaleTimeString(locale, {
                      timeZone: zone,
                      hour: "2-digit",
                      minute: "2-digit",
                    })
                  : t("Menghubungkan…", "Connecting…")}
              </span>
            </div>
            <h1 className="text-h1">
              {t("Manajemen Tugas", "Task management")}
            </h1>
            <p className="text-muted-foreground">
              {t(
                "Atur prioritas, lacak progres, dan jalani hari satu tugas pada satu waktu.",
                "Set priorities, track progress, and take your day one task at a time."
              )}
            </p>
          </div>
          <div className="flex flex-col items-start gap-3">
            <TabsList className="h-11">
              <TabsTrigger value="board">
                <Columns3Icon />
                {t("Papan Kanban", "Kanban")}
              </TabsTrigger>
              <TabsTrigger value="list">
                <ListTodoIcon />
                {t("Daftar", "List")}
              </TabsTrigger>
              <TabsTrigger value="calendar">
                <CalendarDaysIcon />
                {t("Kalender", "Calendar")}
              </TabsTrigger>
            </TabsList>
            <Button
              onClick={() => setEditing("new")}
              disabled={busy || !!dragging}
            >
              <PlusIcon data-icon="inline-start" />
              {t("Tambah tugas baru", "Add new task")}
            </Button>
          </div>
        </header>
        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-secondary/50 p-3">
          <InputGroup className="min-h-11 min-w-48 flex-1">
            <InputGroupAddon>
              <SearchIcon />
            </InputGroupAddon>
            <InputGroupInput
              ref={searchRef}
              aria-label={t("Cari tugas atau tag", "Search tasks or tags")}
              placeholder={t(
                "Cari tugas atau tag… (⌘/Ctrl+F)",
                "Search tasks or tags… (⌘/Ctrl+F)"
              )}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              disabled={!!dragging}
            />
          </InputGroup>
          <FilterCombobox
            label={t("Prioritas", "Priority")}
            emptyLabel={t("Tidak ada pilihan cocok.", "No matching option.")}
            value={priority}
            onChange={setPriority}
            disabled={!!dragging}
            options={[
              { value: "all", label: t("Semua prioritas", "All priorities") },
              ...[1, 2, 3, 4].map((p) => ({
                value: String(p),
                label: priorityLabel(p, locale),
              })),
            ]}
          />
          <FilterCombobox
            label={t("Tag", "Tag")}
            emptyLabel={t("Tidak ada pilihan cocok.", "No matching option.")}
            value={tag}
            onChange={setTag}
            disabled={!!dragging}
            options={[
              { value: "all", label: t("Semua tag", "All tags") },
              ...tags.map((value) => ({ value, label: `#${value}` })),
            ]}
          />
          <FilterCombobox
            label={t("Urutan", "Sort order")}
            emptyLabel={t("Tidak ada pilihan cocok.", "No matching option.")}
            value={sort}
            onChange={setSort}
            disabled={!!dragging}
            options={[
              { value: "manual", label: t("Urutan manual", "Manual order") },
              {
                value: "due",
                label: t("Tenggat terdekat", "Nearest deadline"),
              },
              {
                value: "priority",
                label: t("Prioritas tertinggi", "Highest priority"),
              },
            ]}
          />
          <Button
            variant="outline"
            size="icon"
            aria-label={t("Muat ulang tugas", "Refresh tasks")}
            disabled={query.isFetching || busy || !!dragging}
            onClick={() => void query.refetch()}
          >
            <RefreshCwIcon />
          </Button>
        </div>
        <p className="sr-only" aria-live="polite">
          {announcement}
        </p>
        {query.isPending ? (
          <AgendaLoading />
        ) : query.isError ? (
          <AgendaError retry={() => void query.refetch()} />
        ) : (
          <div className="grid min-w-0 items-start gap-6 2xl:grid-cols-[minmax(0,1fr)_280px]">
            <div className="min-w-0">
              <div className="mb-4 flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
                <span>
                  {t(
                    `${visible.length} dari ${cards.length} tugas`,
                    `${visible.length} of ${cards.length} tasks`
                  )}
                </span>
                <span>
                  {busy
                    ? t("Menyimpan perubahan…", "Saving changes…")
                    : sort !== "manual"
                      ? t(
                          "Pilih urutan manual untuk menggeser kartu.",
                          "Select manual order to drag cards."
                        )
                      : t(
                          "Geser lewat pegangan · Spasi untuk drag dengan keyboard",
                          "Drag using the handle · Space for keyboard dragging"
                        )}
                </span>
              </div>
              <TabsContent value="board">
                <DndContext
                  id="tasks-board"
                  sensors={sensors}
                  collisionDetection={boardCollision}
                  onDragStart={({ active }) => {
                    snapshot.current = cards
                    setDragging(
                      cards.find((item) => item.id === active.id) ?? null
                    )
                  }}
                  onDragEnd={drop}
                  onDragCancel={() => {
                    setDragging(null)
                    setAnnouncement(
                      t("Pemindahan dibatalkan.", "Move cancelled.")
                    )
                  }}
                  accessibility={{
                    screenReaderInstructions: {
                      draggable: t(
                        "Tekan Spasi untuk mengangkat tugas, panah untuk memindahkan, Spasi untuk menjatuhkan, Escape untuk membatalkan.",
                        "Press Space to pick up, arrows to move, Space to drop, Escape to cancel."
                      ),
                    },
                  }}
                >
                  <div className="grid items-start gap-3 md:grid-cols-3">
                    {taskStatuses.map((status) => (
                      <BoardColumn
                        key={status}
                        status={status}
                        title={t(titles[status][0], titles[status][1])}
                        description={t(
                          descriptions[status][0],
                          descriptions[status][1]
                        )}
                        count={
                          visible.filter((item) => item.status === status)
                            .length
                        }
                      >
                        <SortableContext
                          items={visible
                            .filter((item) => item.status === status)
                            .map((item) => item.id)}
                          strategy={verticalListSortingStrategy}
                        >
                          {visible
                            .filter((item) => item.status === status)
                            .map((item) => (
                              <SortableTask
                                key={item.id}
                                item={item}
                                {...cardProps}
                                dragDisabled={sort !== "manual" || busy}
                              />
                            ))}
                        </SortableContext>
                        {!visible.some((item) => item.status === status) && (
                          <Empty className="min-h-36 border border-dashed">
                            <EmptyHeader>
                              <EmptyDescription>
                                {t(
                                  "Belum ada tugas yang cocok. Kamu bisa memindahkan tugas ke sini.",
                                  "No matching tasks. You can move a task here."
                                )}
                              </EmptyDescription>
                            </EmptyHeader>
                          </Empty>
                        )}
                        {status === "active" && (
                          <Button
                            variant="ghost"
                            className="w-full"
                            disabled={busy || !!dragging}
                            onClick={() => setEditing("new")}
                          >
                            <PlusIcon data-icon="inline-start" />
                            {t("Tambah tugas", "Add task")}
                          </Button>
                        )}
                      </BoardColumn>
                    ))}
                  </div>
                  <DragOverlay>
                    {dragging ? (
                      <div className="rounded-xl border border-primary bg-card p-5 shadow-card">
                        <Badge variant="secondary">
                          {priorityLabel(dragging.priority, locale)}
                        </Badge>
                        <p className="mt-3 font-medium break-words">
                          {dragging.title}
                        </p>
                      </div>
                    ) : null}
                  </DragOverlay>
                </DndContext>
              </TabsContent>
              <TabsContent value="list">
                <div className="flex flex-col gap-6">
                  {taskStatuses.map((status) => (
                    <section key={status} className="flex flex-col gap-3">
                      <h2 className="flex items-center gap-2 text-h3">
                        {t(titles[status][0], titles[status][1])}
                        <Badge variant="secondary">
                          {
                            visible.filter((item) => item.status === status)
                              .length
                          }
                        </Badge>
                      </h2>
                      {visible
                        .filter((item) => item.status === status)
                        .map((item) => (
                          <TaskCard key={item.id} item={item} {...cardProps} />
                        ))}
                    </section>
                  ))}
                </div>
              </TabsContent>
              <TabsContent value="calendar">
                <TaskCalendar items={visible} zone={zone} onEdit={setEditing} />
              </TabsContent>
            </div>
            <TaskInsights items={cards} zone={zone} />
          </div>
        )}
      </Tabs>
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

function FilterCombobox({
  label,
  value,
  onChange,
  options,
  disabled,
  emptyLabel,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  options: { label: string; value: string }[]
  disabled?: boolean
  emptyLabel: string
}) {
  return (
    <Combobox
      items={options}
      value={value}
      onValueChange={(next) => next !== null && onChange(next)}
      disabled={disabled}
    >
      <ComboboxInput
        aria-label={label}
        placeholder={label}
        disabled={disabled}
        className="min-h-11 w-full sm:w-44"
      />
      <ComboboxContent>
        <ComboboxEmpty>{emptyLabel}</ComboboxEmpty>
        <ComboboxList>
          {(option: { label: string; value: string }) => (
            <ComboboxItem key={option.value} value={option.value}>
              {option.label}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  )
}
function BoardColumn({
  status,
  title,
  description,
  count,
  children,
}: {
  status: TaskBoardStatus
  title: string
  description: string
  count: number
  children: ReactNode
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status })
  return (
    <section
      ref={setNodeRef}
      aria-label={title}
      className={cn(
        "flex min-h-64 min-w-0 flex-col gap-3 rounded-xl bg-secondary/40 p-3",
        isOver && "ring-2 ring-primary"
      )}
    >
      <header className="flex items-start gap-2 px-1 py-3">
        <span
          className={cn(
            "mt-1.5 size-3 shrink-0 rounded-full",
            status === "done"
              ? "bg-success"
              : status === "in_progress"
                ? "bg-primary"
                : "bg-muted-foreground/40"
          )}
        />
        <div className="min-w-0 flex-1">
          <h2 className="text-h3">{title}</h2>
          <p className="mt-1 text-xs text-muted-foreground">{description}</p>
        </div>
        <Badge variant="secondary">{count}</Badge>
      </header>
      {children}
    </section>
  )
}
function SortableTask({
  item,
  dragDisabled,
  ...props
}: Omit<ComponentProps<typeof TaskCard>, "dragHandle"> & {
  dragDisabled: boolean
}) {
  const { t } = useI18n()
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.id, disabled: dragDisabled })
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(isDragging && "opacity-30")}
    >
      <TaskCard
        item={item}
        {...props}
        dragHandle={
          <button
            ref={setActivatorNodeRef}
            {...attributes}
            {...listeners}
            disabled={dragDisabled}
            aria-label={t(`Seret ${item.title}`, `Drag ${item.title}`)}
            className="-ml-2 flex size-8 shrink-0 touch-none items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-30"
          >
            <GripVerticalIcon className="size-4" />
          </button>
        }
      />
    </div>
  )
}
