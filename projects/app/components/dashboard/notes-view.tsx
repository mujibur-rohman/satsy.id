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
  const notes = useMemo(
    () =>
      [...(result.data?.notes ?? [])]
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .filter(
          (item) =>
            !query ||
            `${item.title} ${item.content}`
              .toLocaleLowerCase(locale)
              .includes(query)
        ),
    [locale, query, result.data?.notes]
  )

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
            aria-label={t("Cari catatan", "Search notes")}
            placeholder={t(
              "Cari judul atau isi catatan…",
              "Search note titles or content…"
            )}
            maxLength={200}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </InputGroup>
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {query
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
            variant="outline"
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
      ) : query ? (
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
                "Coba kata lain atau periksa isi pencarianmu.",
                "Try another term or check your search."
              )}
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button variant="outline" onClick={() => setSearch("")}>
              {t("Hapus pencarian", "Clear search")}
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
