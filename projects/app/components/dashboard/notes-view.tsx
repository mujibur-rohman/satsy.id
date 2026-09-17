"use client"

import { useDeferredValue, useMemo, useState } from "react"
import { NotebookPenIcon, PlusIcon, SearchIcon } from "lucide-react"

import { Mascot } from "@/components/mascot"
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
import { useNotes } from "@/hooks/use-notes"
import { cn } from "@/lib/utils"
import type { MemoryNote } from "@/lib/api/types"
import { NoteCard } from "./note-card"
import { NoteEditor } from "./note-editor"
import { useI18n } from "@/components/locale-provider"

export function NotesView() {
  const { locale, t } = useI18n()
  const result = useNotes({ limit: 200 })
  const [search, setSearch] = useState("")
  const query = useDeferredValue(search.trim().toLocaleLowerCase(locale))
  const [editing, setEditing] = useState<MemoryNote | "new" | null>(null)
  const [label, setLabel] = useState("all")
  const all = useMemo(
    () =>
      [...(result.data?.notes ?? [])].sort((a, b) =>
        b.updatedAt.localeCompare(a.updatedAt)
      ),
    [result.data?.notes]
  )
  // Every label in use, most used first, so the busiest ones stay reachable
  // without scrolling past the one-off ones.
  const labels = useMemo(() => {
    const counts = new Map<string, number>()
    for (const item of all) {
      for (const tag of item.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1)
    }
    return [...counts.entries()].sort(
      (a, b) => b[1] - a[1] || a[0].localeCompare(b[0])
    )
  }, [all])
  const notes = useMemo(
    () =>
      all.filter(
        (item) =>
          (!query ||
            `${item.title} ${item.content} ${item.tags.join(" ")}`
              .toLocaleLowerCase(locale)
              .includes(query)) &&
          (label === "all" || item.tags.includes(label))
      ),
    [all, label, locale, query]
  )
  const filtered = Boolean(query) || label !== "all"

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="text-h1">{t("Catatan", "Notes")}</h1>
          <p className="max-w-[70ch] text-muted-foreground">
            {t(
              "Simpan ide dan detail kecil agar gampang ditemukan lagi.",
              "Keep ideas and small details easy to find later."
            )}
          </p>
        </div>
        <Button
          className="min-h-12 w-full sm:w-auto"
          onClick={() => setEditing("new")}
        >
          <PlusIcon data-icon="inline-start" />
          {t("Tambah catatan", "Add note")}
        </Button>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <InputGroup className="min-h-12 w-full sm:max-w-sm">
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
          <InputGroupInput
            aria-label={t("Cari catatan atau label", "Search notes or labels")}
            placeholder={t(
              "Cari judul, isi, atau label…",
              "Search titles, content, or labels…"
            )}
            maxLength={200}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </InputGroup>
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {filtered
            ? t(
                `${notes.length} catatan ditemukan`,
                `${notes.length} notes found`
              )
            : t(
                `${result.data?.total ?? 0} catatan`,
                `${result.data?.total ?? 0} notes`
              )}
        </p>
      </div>

      {labels.length > 0 && (
        <div
          className="-mt-3 flex flex-wrap gap-2"
          role="group"
          aria-label={t("Saring menurut label", "Filter by label")}
        >
          <LabelChip
            active={label === "all"}
            count={all.length}
            onClick={() => setLabel("all")}
          >
            {t("Semua", "All")}
          </LabelChip>
          {labels.map(([tag, count]) => (
            <LabelChip
              key={tag}
              active={label === tag}
              count={count}
              onClick={() => setLabel(label === tag ? "all" : tag)}
            >
              #{tag}
            </LabelChip>
          ))}
        </div>
      )}

      {result.isPending ? (
        <div className="columns-1 gap-4 md:columns-2 xl:columns-3">
          {[160, 240, 190, 280, 180, 220].map((height, index) => (
            <Skeleton
              key={index}
              className="mb-4 break-inside-avoid rounded-2xl"
              style={{ height }}
            />
          ))}
        </div>
      ) : result.isError ? (
        <div className="rounded-2xl border border-border bg-card p-8 text-center">
          <p className="text-destructive-text">
            {t(
              "Catatan belum bisa dimuat. Coba lagi sebentar.",
              "Notes could not be loaded. Try again shortly."
            )}
          </p>
          <Button
            variant="outlined"
            className="mt-4 min-h-11"
            onClick={() => void result.refetch()}
          >
            {t("Coba lagi", "Try again")}
          </Button>
        </div>
      ) : notes.length ? (
        <section
          className="columns-1 gap-4 md:columns-2 xl:columns-3"
          aria-label={t("Daftar catatan", "Note list")}
        >
          {notes.map((item) => (
            <NoteCard key={item.id} note={item} onEdit={setEditing} />
          ))}
        </section>
      ) : filtered ? (
        <Empty className="min-h-80 border border-dashed border-border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <SearchIcon />
            </EmptyMedia>
            <EmptyTitle>
              {t("Catatan tidak ditemukan", "No notes found")}
            </EmptyTitle>
            <EmptyDescription>
              {t(
                "Coba kata lain, atau lepas label yang sedang dipakai.",
                "Try another term, or drop the label you are filtering by."
              )}
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button
              variant="outlined"
              onClick={() => {
                setSearch("")
                setLabel("all")
              }}
            >
              {t("Hapus filter", "Clear filters")}
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <Empty className="min-h-96 border border-dashed border-border">
          <EmptyHeader>
            <EmptyMedia>
              <Mascot pose="documents" size={112} />
            </EmptyMedia>
            <EmptyTitle>{t("Belum ada catatan", "No notes yet")}</EmptyTitle>
            <EmptyDescription>
              {t(
                "Ide pertama bisa dimulai dari satu kalimat pendek.",
                "Your first idea can start with one short sentence."
              )}
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button className="min-h-11" onClick={() => setEditing("new")}>
              <NotebookPenIcon data-icon="inline-start" />
              {t("Buat catatan pertama", "Create your first note")}
            </Button>
          </EmptyContent>
        </Empty>
      )}

      {editing && (
        <NoteEditor
          key={editing === "new" ? "new" : editing.id}
          note={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  )
}

/** One label in the filter row, carrying how many notes it would leave. */
function LabelChip({
  active,
  count,
  onClick,
  children,
}: {
  active: boolean
  count: number
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "inline-flex min-h-9 max-w-full items-center gap-2 rounded-full border px-3 text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
        active
          ? "border-transparent bg-primary text-primary-foreground"
          : "border-border bg-card text-muted-foreground hover:bg-muted"
      )}
    >
      <span className="truncate">{children}</span>
      <span className={cn("text-xs", !active && "text-faint-foreground")}>
        {count}
      </span>
    </button>
  )
}
