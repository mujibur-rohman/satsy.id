"use client"

import { useCallback, useEffect, useState } from "react"
import { useRouter } from "@/hooks/use-app-router"
import {
  CalendarCheckIcon,
  FileTextIcon,
  LightbulbIcon,
  NotebookPenIcon,
  SearchIcon,
  XIcon,
} from "lucide-react"

import { useI18n } from "@/components/locale-provider"
import { Badge, Button } from "@/components/mantine/primitives"
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/mantine/command"
import {
  Dialog,
  DialogContent,
  DialogClose,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/mantine/overlays"
import { useMemorySearch } from "@/hooks/use-memory-search"
import type { MemoryKind } from "@/lib/api/types"
import { ROUTES } from "@/lib/routes"

const DEBOUNCE_MS = 350
const SOURCE_PATTERN = /^\[([^\]]+)\]\n?/u

const RESULT_ICONS = {
  fact: LightbulbIcon,
  preference: LightbulbIcon,
  document_chunk: FileTextIcon,
  event_log: CalendarCheckIcon,
  note: NotebookPenIcon,
} satisfies Record<MemoryKind, typeof SearchIcon>

export function DashboardSearch() {
  const { t } = useI18n()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState("")
  const [query, setQuery] = useState("")
  const { data, isFetching, isError } = useMemorySearch(query)
  const term = typed.trim()
  const pages = [
    { label: t("Hari Ini", "Today"), href: ROUTES.dashboard },
    { label: t("Pengingat", "Reminders"), href: ROUTES.reminders },
    { label: t("Tugas", "Tasks"), href: ROUTES.tasks },
    { label: t("Catatan", "Notes"), href: ROUTES.notes },
    { label: t("Acara", "Events"), href: ROUTES.events },
    { label: t("Keuangan", "Finance"), href: ROUTES.finance },
    { label: t("File", "Files"), href: ROUTES.files },
    { label: "Energy", href: ROUTES.settingsEnergy },
    { label: t("Riwayat", "History"), href: ROUTES.history },
    { label: t("Langganan", "Subscription"), href: ROUTES.subscription },
    { label: t("Pengaturan", "Settings"), href: ROUTES.settings },
  ]
  const matchingPages = term
    ? pages.filter((page) =>
        page.label.toLocaleLowerCase().includes(term.toLocaleLowerCase())
      )
    : pages.slice(0, 5)

  const changeOpen = useCallback((next: boolean) => {
    setOpen(next)
    if (!next) {
      setTyped("")
      setQuery("")
    }
  }, [])

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault()
        changeOpen(!open)
      }
    }

    document.addEventListener("keydown", onKeyDown)
    return () => document.removeEventListener("keydown", onKeyDown)
  }, [changeOpen, open])

  useEffect(() => {
    if (!open) return
    const timer = setTimeout(() => setQuery(term), DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [open, term])

  function navigate(href: string) {
    changeOpen(false)
    router.push(href)
  }

  const results = query && query === term ? (data?.hits ?? []) : []
  const searching = Boolean(term && (query !== term || isFetching))

  return (
    <>
      <Button
        type="button"
        variant="outlined"
        className="ml-auto min-h-11 min-w-11 gap-2 text-muted-foreground sm:min-w-52 sm:justify-start"
        onClick={() => changeOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <span className="sr-only">{t("Buka pencarian", "Open search")} </span>
        <SearchIcon data-icon="inline-start" />
        <span className="hidden sm:inline">{t("Cari…", "Search…")}</span>
        <kbd
          aria-hidden="true"
          className="ml-auto hidden rounded border border-border px-1.5 text-xs font-normal sm:inline"
        >
          ⌘/Ctrl K
        </kbd>
      </Button>

      <Dialog open={open} onOpenChange={changeOpen}>
        <DialogContent
          mobileLayout="search"
          className="top-[25%] w-full max-w-[calc(100%-2rem)] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-xl"
          showCloseButton={false}
        >
          <DialogHeader className="sr-only">
            <DialogTitle>{t("Cari di Satsy", "Search Satsy")}</DialogTitle>
            <DialogDescription>
              {t(
                "Cari halaman, catatan, dan dokumen.",
                "Search pages, notes, and documents."
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="workspace-search-heading">
            <span>{t("Cari di Satsy", "Search Satsy")}</span>
            <DialogClose aria-label={t("Tutup pencarian", "Close search")}>
              <XIcon size={20} aria-hidden="true" />
            </DialogClose>
          </div>
          <Command shouldFilter={false}>
            <CommandInput
              value={typed}
              onValueChange={setTyped}
              placeholder={t(
                "Cari halaman, catatan, atau dokumen…",
                "Search pages, notes, or documents…"
              )}
              aria-label={t("Kata pencarian", "Search term")}
              maxLength={500}
              autoFocus
            />
            <CommandList>
              {matchingPages.length > 0 && (
                <CommandGroup heading={t("Halaman", "Pages")}>
                  {matchingPages.map((page) => (
                    <CommandItem
                      key={page.href}
                      value={`page-${page.href}`}
                      onSelect={() => navigate(page.href)}
                    >
                      <SearchIcon aria-hidden="true" />
                      <span>{page.label}</span>
                      <Badge variant="light" className="ml-auto">
                        {t("Halaman", "Page")}
                      </Badge>
                    </CommandItem>
                  ))}
                </CommandGroup>
              )}

              {term && (
                <CommandGroup
                  heading={t("Catatan dan dokumen", "Notes and documents")}
                >
                  {results.map((hit) => {
                    const Icon = RESULT_ICONS[hit.kind]
                    const source = SOURCE_PATTERN.exec(hit.content)?.[1]
                    const content = hit.content
                      .replace(SOURCE_PATTERN, "")
                      .trim()
                    const category = {
                      fact: t("Fakta", "Fact"),
                      preference: t("Preferensi", "Preference"),
                      document_chunk: t("Dokumen", "Document"),
                      event_log: t("Catatan kejadian", "Event log"),
                      note: t("Catatan", "Note"),
                    }[hit.kind]
                    return (
                      <CommandItem
                        key={hit.id}
                        value={`result-${hit.id}`}
                        onSelect={() =>
                          navigate(
                            `${ROUTES.search}?q=${encodeURIComponent(term)}`
                          )
                        }
                      >
                        <Icon aria-hidden="true" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate">{content}</span>
                          {source && (
                            <span className="block truncate text-xs text-muted-foreground">
                              {source}
                            </span>
                          )}
                        </span>
                        <Badge variant="light" className="shrink-0">
                          {category}
                        </Badge>
                      </CommandItem>
                    )
                  })}
                  {searching && (
                    <p className="px-3 py-3 text-sm text-muted-foreground">
                      {t("Mencari…", "Searching…")}
                    </p>
                  )}
                  {!searching && isError && (
                    <p className="px-3 py-3 text-sm text-destructive-text">
                      {t(
                        "Pencarian belum bisa dimuat.",
                        "Search could not be loaded."
                      )}
                    </p>
                  )}
                  {!searching && !isError && results.length === 0 && (
                    <p className="px-3 py-3 text-sm text-muted-foreground">
                      {t("Belum ada hasil.", "No results yet.")}
                    </p>
                  )}
                </CommandGroup>
              )}
            </CommandList>
          </Command>
        </DialogContent>
      </Dialog>
    </>
  )
}
