"use client"

import { useEffect, useState } from "react"
import { PlusIcon, SearchIcon } from "lucide-react"
import { useBulkItems, useItems } from "@/hooks/use-items"
import { useSession } from "@/hooks/use-session"
import type { Item, ItemStatus } from "@/lib/api/types"
import {
  describeLead,
  describeRecurrence,
  displayTime,
  scheduledAt,
} from "@/lib/agenda"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Checkbox } from "@/components/ui/checkbox"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import {
  InputGroup,
  InputGroupInput,
  InputGroupAddon,
} from "@/components/ui/input-group"
import {
  CompoundTabs,
  CompoundTabsList,
  CompoundTabsTrigger,
  CompoundTabsContent,
} from "@/components/ui/compound-tabs"
import { ReminderEditor } from "./reminder-editor"
import { AgendaActions } from "./agenda-actions"
import { AgendaLoading, AgendaError, AgendaEmpty } from "./agenda-feedback"
import { useI18n } from "@/components/locale-provider"
import { cn } from "@/lib/utils"

const filters: {
  value: string
  label: [string, string]
  status: ItemStatus[]
}[] = [
  {
    value: "open",
    label: ["Belum selesai", "Open"],
    status: ["active", "snoozed"],
  },
  { value: "snoozed", label: ["Ditunda", "Snoozed"], status: ["snoozed"] },
  { value: "done", label: ["Selesai", "Done"], status: ["done"] },
]
export function RemindersView() {
  const { locale, t } = useI18n()
  const { user } = useSession()
  const zone = user?.timezone ?? "Asia/Jakarta"
  const [filter, setFilter] = useState("open")
  const [search, setSearch] = useState("")
  const [query, setQuery] = useState("")
  const [offset, setOffset] = useState(0)
  const [editing, setEditing] = useState<Item | "new" | null>(null)
  const [selected, setSelected] = useState<Set<string>>(() => new Set())
  const [confirmDelete, setConfirmDelete] = useState(false)
  const bulkItems = useBulkItems()
  useEffect(() => {
    const nextQuery = search.trim()
    if (nextQuery === query) return

    const timer = setTimeout(() => {
      setQuery(nextQuery)
      setOffset(0)
      setSelected(new Set())
    }, 300)

    return () => clearTimeout(timer)
  }, [search, query])

  const result = useItems({
    kind: ["reminder"],
    status: filters.find((f) => f.value === filter)!.status,
    q: query,
    limit: 20,
    offset,
  })
  const items = result.data?.items ?? []
  const selectedOnPage = items.filter((item) => selected.has(item.id))
  const allSelected = items.length > 0 && selectedOnPage.length === items.length

  function toggleSelection(id: string, checked: boolean) {
    setSelected((current) => {
      const next = new Set(current)
      if (checked) next.add(id)
      else next.delete(id)
      return next
    })
  }

  function resetSelection() {
    setSelected(new Set())
  }

  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="text-h1">{t("Pengingat", "Reminders")}</h1>
          <p className="text-muted-foreground">
            {t(
              "Pengingat penting, di waktu yang tepat.",
              "The right reminder, at the right time."
            )}
          </p>
        </div>
        <Button
          onClick={() => setEditing("new")}
          className="min-h-12 w-full sm:w-auto"
        >
          <PlusIcon data-icon="inline-start" />
          {t("Tambah pengingat", "Add reminder")}
        </Button>
      </header>
      <CompoundTabs
        value={filter}
        onValueChange={(v) => {
          setFilter(String(v))
          setOffset(0)
          resetSelection()
        }}
        className="gap-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <CompoundTabsList className="min-h-10 w-full sm:w-fit">
            {filters.map((f) => (
              <CompoundTabsTrigger
                key={f.value}
                value={f.value}
                className="min-h-9 px-3"
              >
                {t(...f.label)}
              </CompoundTabsTrigger>
            ))}
          </CompoundTabsList>
          <form
            className="w-full sm:w-80"
            onSubmit={(e) => {
              e.preventDefault()
              setQuery(search.trim())
              setOffset(0)
              resetSelection()
            }}
          >
            <InputGroup className="min-h-12">
              <InputGroupAddon>
                <SearchIcon />
              </InputGroupAddon>
              <InputGroupInput
                aria-label={t("Cari pengingat", "Search reminders")}
                placeholder={t("Cari pengingat…", "Search reminders…")}
                enterKeyHint="search"
                maxLength={200}
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  if (!e.target.value) {
                    setQuery("")
                    setOffset(0)
                    resetSelection()
                  }
                }}
              />
            </InputGroup>
          </form>
        </div>
        {filters.map((f) => (
          <CompoundTabsContent key={f.value} value={f.value}>
            <section
              className="overflow-hidden rounded-2xl border border-border bg-card"
              aria-label={t(...f.label)}
              aria-busy={result.isFetching}
            >
              <div className="grid grid-cols-[44px_minmax(0,1fr)_44px] items-center gap-4 border-b border-border px-4 py-4 text-sm text-muted-foreground sm:px-6 lg:grid-cols-[44px_minmax(0,1fr)_minmax(7rem,0.25fr)_minmax(7rem,0.25fr)_44px]">
                <div className="flex items-center">
                  {items.length > 0 && (
                    <Checkbox
                      className="min-h-11 min-w-11 items-center justify-center"
                      color="primary"
                      size="sm"
                      checked={allSelected}
                      indeterminate={selectedOnPage.length > 0 && !allSelected}
                      onChange={(event) => {
                        setSelected(
                          event.target.checked
                            ? new Set(items.map((item) => item.id))
                            : new Set()
                        )
                      }}
                      aria-label={t(
                        "Pilih semua pengingat di halaman ini",
                        "Select all reminders on this page"
                      )}
                    />
                  )}
                </div>
                <span>
                  {result.data
                    ? t(
                        `${result.data.total} pengingat`,
                        `${result.data.total} reminders`
                      )
                    : t("Pengingat kamu", "Your reminders")}
                  {query && ` · “${query}”`}
                </span>
                <span className="hidden lg:block">
                  {t("Kategori", "Category")}
                </span>
                <span className="hidden lg:block">
                  {t("Pengulangan", "Repeat")}
                </span>
              </div>
              {selectedOnPage.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-primary/5 px-4 py-3 sm:px-6">
                  <span className="text-sm font-medium">
                    {t(
                      `${selectedOnPage.length} dipilih`,
                      `${selectedOnPage.length} selected`
                    )}
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {filter !== "done" && (
                      <Button
                        size="sm"
                        disabled={bulkItems.isPending}
                        onClick={() => {
                          bulkItems.mutate(
                            {
                              ids: selectedOnPage.map((item) => item.id),
                              action: "complete",
                            },
                            { onSuccess: resetSelection }
                          )
                        }}
                      >
                        {t("Tandai selesai", "Mark done")}
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="outlined"
                      disabled={bulkItems.isPending}
                      onClick={() => setConfirmDelete(true)}
                    >
                      {t("Hapus", "Delete")}
                    </Button>
                  </div>
                </div>
              )}
              {result.isPending ? (
                <AgendaLoading />
              ) : result.isError ? (
                <div className="p-4">
                  <AgendaError retry={() => void result.refetch()} />
                </div>
              ) : result.data.items.length ? (
                <ul className="divide-y divide-border px-2 sm:px-3">
                  {result.data.items.map((item) => (
                    <ReminderTableRow
                      key={item.id}
                      item={item}
                      zone={zone}
                      locale={locale}
                      selected={selected.has(item.id)}
                      onSelect={(checked) => toggleSelection(item.id, checked)}
                      onEdit={setEditing}
                    />
                  ))}
                </ul>
              ) : (
                <AgendaEmpty
                  filtered={!!query || filter !== "open"}
                  onCreate={() => setEditing("new")}
                />
              )}
              {(offset > 0 || (result.data?.total ?? 0) > 20) && (
                <div className="flex items-center justify-between border-t border-border p-4">
                  <Button
                    variant="outlined"
                    disabled={offset === 0 || result.isFetching}
                    onClick={() => {
                      setOffset(Math.max(0, offset - 20))
                      resetSelection()
                    }}
                    className="min-h-11"
                  >
                    {t("Sebelumnya", "Previous")}
                  </Button>
                  <span className="text-sm">
                    {t(`Halaman ${offset / 20 + 1}`, `Page ${offset / 20 + 1}`)}
                  </span>
                  <Button
                    variant="outlined"
                    disabled={
                      !result.data ||
                      offset + 20 >= result.data.total ||
                      result.isFetching
                    }
                    onClick={() => {
                      setOffset(offset + 20)
                      resetSelection()
                    }}
                    className="min-h-11"
                  >
                    {t("Berikutnya", "Next")}
                  </Button>
                </div>
              )}
            </section>
          </CompoundTabsContent>
        ))}
      </CompoundTabs>

      {editing && (
        <ReminderEditor
          key={editing === "new" ? "new" : editing.id}
          item={editing === "new" ? undefined : editing}
          zone={zone}
          onClose={() => setEditing(null)}
        />
      )}
      <AlertDialog
        open={confirmDelete}
        onOpenChange={(open) => {
          if (!bulkItems.isPending) setConfirmDelete(open)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("Hapus pengingat yang dipilih?", "Delete selected reminders?")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t(
                `${selectedOnPage.length} pengingat akan dihapus dari daftar.`,
                `${selectedOnPage.length} reminders will be removed from the list.`
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={bulkItems.isPending}>
              {t("Batal", "Cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              variant="light"
              color="error"
              disabled={bulkItems.isPending || selectedOnPage.length === 0}
              onClick={() => {
                bulkItems.mutate(
                  {
                    ids: selectedOnPage.map((item) => item.id),
                    action: "delete",
                  },
                  {
                    onSuccess: () => {
                      setConfirmDelete(false)
                      resetSelection()
                    },
                  }
                )
              }}
            >
              {t("Hapus pengingat", "Delete reminders")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function ReminderTableRow({
  item,
  zone,
  locale,
  selected,
  onSelect,
  onEdit,
}: {
  item: Item
  zone: string
  locale: string
  selected: boolean
  onSelect: (checked: boolean) => void
  onEdit: (item: Item) => void
}) {
  const { t } = useI18n()
  const time = scheduledAt(item)
  const done = item.status === "done"
  const repeat = describeRecurrence(item.recurrence, locale)
  const lead = !done && describeLead(item.leadMinutes, locale)
  const category = item.tags[0]

  return (
    <li
      className={cn(
        "grid grid-cols-[44px_minmax(0,1fr)_44px] items-center gap-4 rounded-xl px-2 py-4 transition-colors hover:bg-muted/40 sm:px-3 lg:grid-cols-[44px_minmax(0,1fr)_minmax(7rem,0.25fr)_minmax(7rem,0.25fr)_44px]",
        selected && "bg-primary/5"
      )}
    >
      <div className="self-start pt-1">
        <Checkbox
                      className="min-h-11 min-w-11 items-center justify-center"
          color="primary"
          size="sm"
          checked={selected}
          onChange={(event) => onSelect(event.target.checked)}
          aria-label={t(`Pilih ${item.title}`, `Select ${item.title}`)}
        />
      </div>
      <div className="min-w-0 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <p
            className={cn(
              "font-medium break-words",
              done && "text-muted-foreground line-through"
            )}
          >
            {item.title}
          </p>
          {item.status === "snoozed" && (
            <Badge variant="light">{t("Ditunda", "Snoozed")}</Badge>
          )}
        </div>
        {item.body && (
          <p className="line-clamp-2 text-sm whitespace-pre-wrap text-muted-foreground">
            {item.body}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span>
            {time
              ? displayTime(time, zone, locale)
              : t("Tanpa jadwal", "Unscheduled")}
          </span>
          {lead && <span className="text-primary">{lead}</span>}
          <span className="lg:hidden">
            {category ? `#${category}` : t("Tanpa kategori", "Uncategorized")}
          </span>
          {repeat && <span className="lg:hidden">{repeat}</span>}
        </div>
      </div>
      <div className="hidden min-w-0 lg:block">
        {category ? (
          <Badge variant="light" className="max-w-full truncate">
            {category}
          </Badge>
        ) : (
          <span className="text-sm text-muted-foreground">—</span>
        )}
      </div>
      <span className="hidden text-sm text-muted-foreground lg:block">
        {repeat ?? t("Sekali", "Once")}
      </span>
      <AgendaActions item={item} zone={zone} onEdit={onEdit} />
    </li>
  )
}
