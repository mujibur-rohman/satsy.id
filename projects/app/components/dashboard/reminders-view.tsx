"use client"

import { useEffect, useState } from "react"
import { PlusIcon, SearchIcon } from "lucide-react"
import { useItems } from "@/hooks/use-items"
import { useSession } from "@/hooks/use-session"
import type { Item, ItemStatus } from "@/lib/api/types"
import { Button } from "@/components/ui/button"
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
import { AgendaRow } from "./agenda-row"
import { AgendaLoading, AgendaError, AgendaEmpty } from "./agenda-feedback"
import { useI18n } from "@/components/locale-provider"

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
  const { t } = useI18n()
  const { user } = useSession()
  const zone = user?.timezone ?? "Asia/Jakarta"
  const [filter, setFilter] = useState("open")
  const [search, setSearch] = useState("")
  const [query, setQuery] = useState("")
  const [offset, setOffset] = useState(0)
  const [editing, setEditing] = useState<Item | "new" | null>(null)
  useEffect(() => {
    const nextQuery = search.trim()
    if (nextQuery === query) return

    const timer = setTimeout(() => {
      setQuery(nextQuery)
      setOffset(0)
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
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="text-h1">{t("Pengingat", "Reminders")}</h1>
          <p className="text-muted-foreground">
            {t(
              "Biar Satsy yang ingetin, kamu bisa fokus ke yang lain.",
              "Let Satsy remember so you can focus on everything else."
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
        }}
        className="gap-6"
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
              <div className="flex flex-wrap justify-between gap-2 border-b border-border px-6 py-4 text-sm text-muted-foreground">
                <span>
                  {result.data
                    ? t(
                        `${result.data.total} pengingat`,
                        `${result.data.total} reminders`
                      )
                    : t("Pengingat kamu", "Your reminders")}
                  {query && ` · “${query}”`}
                </span>
                <span>{zone}</span>
              </div>
              {result.isPending ? (
                <AgendaLoading />
              ) : result.isError ? (
                <div className="p-4">
                  <AgendaError retry={() => void result.refetch()} />
                </div>
              ) : result.data.items.length ? (
                <ul className="flex flex-col p-2">
                  {result.data.items.map((item) => (
                    <AgendaRow
                      key={item.id}
                      item={item}
                      zone={zone}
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
                    onClick={() => setOffset(Math.max(0, offset - 20))}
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
                    onClick={() => setOffset(offset + 20)}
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
    </div>
  )
}
