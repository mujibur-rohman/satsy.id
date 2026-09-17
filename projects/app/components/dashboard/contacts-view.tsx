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
import { useI18n } from "@/components/locale-provider"

export function ContactsView() {
  const { locale, t } = useI18n()
  const result = useItems({
    kind: ["contact"],
    status: ["active"],
    limit: 200,
  })
  const [search, setSearch] = useState("")
  const query = useDeferredValue(search.trim().toLocaleLowerCase(locale))
  const [editing, setEditing] = useState<Item | "new" | null>(null)
  const contacts = useMemo(
    () =>
      [...(result.data?.items ?? [])]
        .sort((a, b) => a.title.localeCompare(b.title, locale))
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
            .toLocaleLowerCase(locale)
            .includes(query)
        }),
    [locale, query, result.data?.items]
  )

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="text-h1">{t("Kontak", "Contacts")}</h1>
          <p className="max-w-[65ch] text-muted-foreground">
            {t(
              "Simpan orang penting agar pengingat dan tugas punya konteks yang jelas.",
              "Keep important people so reminders and tasks have clear context."
            )}
          </p>
        </div>
        <Button
          className="min-h-12 w-full sm:w-auto"
          onClick={() => setEditing("new")}
        >
          <PlusIcon data-icon="inline-start" />
          {t("Tambah kontak", "Add contact")}
        </Button>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <InputGroup className="min-h-12 w-full sm:max-w-sm">
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
          <InputGroupInput
            aria-label={t("Cari kontak", "Search contacts")}
            placeholder={t(
              "Cari nama, perusahaan, email…",
              "Search names, companies, or email…"
            )}
            maxLength={200}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </InputGroup>
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {query
            ? t(
                `${contacts.length} kontak ditemukan`,
                `${contacts.length} contacts found`
              )
            : t(
                `${result.data?.total ?? 0} kontak`,
                `${result.data?.total ?? 0} contacts`
              )}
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
            {t(
              "Kontak belum bisa dimuat. Coba lagi sebentar.",
              "Contacts could not be loaded. Try again shortly."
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
      ) : contacts.length ? (
        <section
          className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"
          aria-label={t("Daftar kontak", "Contact list")}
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
            <EmptyTitle>
              {t("Kontak tidak ditemukan", "No contacts found")}
            </EmptyTitle>
            <EmptyDescription>
              {t(
                "Coba cari dengan nama, perusahaan, email, atau nomor telepon.",
                "Try a name, company, email address, or phone number."
              )}
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button variant="outlined" onClick={() => setSearch("")}>
              {t("Hapus pencarian", "Clear search")}
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <Empty className="min-h-96 border border-dashed border-border">
          <EmptyHeader>
            <EmptyMedia>
              <Mascot pose="chatting" size={112} />
            </EmptyMedia>
            <EmptyTitle>{t("Belum ada kontak", "No contacts yet")}</EmptyTitle>
            <EmptyDescription>
              {t(
                "Tambahkan orang yang sering muncul di tugas dan pengingatmu.",
                "Add people who often appear in your tasks and reminders."
              )}
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button className="min-h-11" onClick={() => setEditing("new")}>
              <ContactRoundIcon data-icon="inline-start" />
              {t("Buat kontak pertama", "Create your first contact")}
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
