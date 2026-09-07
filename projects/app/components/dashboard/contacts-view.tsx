"use client"

import { useDeferredValue, useMemo, useState } from "react"
import { ContactRoundIcon, PlusIcon, SearchIcon } from "lucide-react"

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
import { useItems } from "@/hooks/use-items"
import type { Item } from "@/lib/api/types"
import { ContactCard } from "./contact-card"
import { ContactEditor } from "./contact-editor"

export function ContactsView() {
  const result = useItems({
    kind: ["contact"],
    status: ["active"],
    limit: 200,
  })
  const [search, setSearch] = useState("")
  const query = useDeferredValue(search.trim().toLocaleLowerCase("id-ID"))
  const [editing, setEditing] = useState<Item | "new" | null>(null)
  const contacts = useMemo(
    () =>
      [...(result.data?.items ?? [])]
        .sort((a, b) => a.title.localeCompare(b.title, "id-ID"))
        .filter((contact) => {
          if (!query) return true
          return [
            contact.title,
            contact.contactCompany,
            contact.contactEmail,
            contact.contactPhone,
            contact.body,
            ...contact.tags,
          ]
            .filter(Boolean)
            .join(" ")
            .toLocaleLowerCase("id-ID")
            .includes(query)
        }),
    [query, result.data?.items]
  )

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="text-h1">Kontak</h1>
          <p className="max-w-[65ch] text-muted-foreground">
            Simpan orang penting agar pengingat dan tugas punya konteks yang
            jelas.
          </p>
        </div>
        <Button
          className="min-h-12 w-full sm:w-auto"
          onClick={() => setEditing("new")}
        >
          <PlusIcon data-icon="inline-start" />
          Tambah kontak
        </Button>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <InputGroup className="min-h-12 w-full sm:max-w-sm">
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
          <InputGroupInput
            aria-label="Cari kontak"
            placeholder="Cari nama, perusahaan, email…"
            maxLength={200}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </InputGroup>
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {query
            ? `${contacts.length} kontak ditemukan`
            : `${result.data?.total ?? 0} kontak`}
        </p>
      </div>

      {result.isPending ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, index) => (
            <Skeleton key={index} className="h-64 rounded-2xl" />
          ))}
        </div>
      ) : result.isError ? (
        <div className="rounded-2xl border border-border bg-card p-8 text-center">
          <p className="text-destructive-text">
            Kontak belum bisa dimuat. Coba lagi sebentar.
          </p>
          <Button
            variant="outline"
            className="mt-4 min-h-11"
            onClick={() => void result.refetch()}
          >
            Coba lagi
          </Button>
        </div>
      ) : contacts.length ? (
        <section
          className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"
          aria-label="Daftar kontak"
        >
          {contacts.map((contact) => (
            <ContactCard
              key={contact.id}
              contact={contact}
              onEdit={setEditing}
            />
          ))}
        </section>
      ) : query ? (
        <Empty className="min-h-80 border border-dashed border-border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <SearchIcon />
            </EmptyMedia>
            <EmptyTitle>Kontak tidak ditemukan</EmptyTitle>
            <EmptyDescription>
              Coba cari dengan nama, perusahaan, email, atau nomor telepon.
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
              <Mascot pose="chatting" size={112} />
            </EmptyMedia>
            <EmptyTitle>Belum ada kontak</EmptyTitle>
            <EmptyDescription>
              Tambahkan orang yang sering muncul di tugas dan pengingatmu.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button className="min-h-11" onClick={() => setEditing("new")}>
              <ContactRoundIcon data-icon="inline-start" />
              Buat kontak pertama
            </Button>
          </EmptyContent>
        </Empty>
      )}

      {editing && (
        <ContactEditor
          key={editing === "new" ? "new" : editing.id}
          contact={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  )
}
