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

export function NotesView() {
  const result = useNotes({ limit: 200 })
  const [search, setSearch] = useState("")
  const query = useDeferredValue(search.trim().toLocaleLowerCase("id-ID"))
  const [editing, setEditing] = useState<MemoryNote | "new" | null>(null)
  const notes = useMemo(
    () =>
      [...(result.data?.notes ?? [])]
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .filter(
          (item) =>
            !query ||
            `${item.title} ${item.content}`
              .toLocaleLowerCase("id-ID")
              .includes(query)
        ),
    [query, result.data?.notes]
  )

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="text-h1">Catatan</h1>
          <p className="max-w-[70ch] text-muted-foreground">
            Simpan ide dan detail kecil agar gampang ditemukan lagi.
          </p>
        </div>
        <Button
          className="min-h-12 w-full sm:w-auto"
          onClick={() => setEditing("new")}
        >
          <PlusIcon data-icon="inline-start" />
          Tambah catatan
        </Button>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <InputGroup className="min-h-12 w-full sm:max-w-sm">
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
          <InputGroupInput
            aria-label="Cari catatan"
            placeholder="Cari judul atau isi catatan…"
            maxLength={200}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </InputGroup>
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {query
            ? `${notes.length} catatan ditemukan`
            : `${result.data?.total ?? 0} catatan`}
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
            Catatan belum bisa dimuat. Coba lagi sebentar.
          </p>
          <Button
            variant="outline"
            className="mt-4 min-h-11"
            onClick={() => void result.refetch()}
          >
            Coba lagi
          </Button>
        </div>
      ) : notes.length ? (
        <section
          className="columns-1 gap-4 md:columns-2 xl:columns-3"
          aria-label="Daftar catatan"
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
            <EmptyTitle>Catatan tidak ditemukan</EmptyTitle>
            <EmptyDescription>
              Coba kata lain atau periksa isi pencarianmu.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button variant="outline" onClick={() => setSearch("")}>
              Hapus pencarian
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <Empty className="min-h-96 border border-dashed border-border">
          <EmptyHeader>
            <EmptyMedia>
              <Mascot pose="documents" size={112} />
            </EmptyMedia>
            <EmptyTitle>Belum ada catatan</EmptyTitle>
            <EmptyDescription>
              Ide pertama bisa dimulai dari satu kalimat pendek.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button className="min-h-11" onClick={() => setEditing("new")}>
              <NotebookPenIcon data-icon="inline-start" />
              Buat catatan pertama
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
