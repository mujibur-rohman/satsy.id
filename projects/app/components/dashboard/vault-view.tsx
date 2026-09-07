"use client"

import { useDeferredValue, useMemo, useState } from "react"
import {
  ExternalLinkIcon,
  LockIcon,
  LockOpenIcon,
  PlusIcon,
  SearchIcon,
  ShieldIcon,
} from "lucide-react"

import { Mascot } from "@/components/mascot"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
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
import { Progress } from "@/components/ui/progress"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  useOpenVaultFile,
  useSetFileVault,
  useVault,
  useVaultFiles,
  useVaultStorage,
} from "@/hooks/use-vault"
import type { Attachment, VaultEntry } from "@/lib/api/types"
import { formatBytes, formatDate } from "@/lib/format"
import { VaultEditor } from "./vault-editor"
import { VaultEntryCard } from "./vault-entry-card"
import { useI18n } from "@/components/locale-provider"

export function VaultView() {
  const { locale, t } = useI18n()
  const entries = useVault({ limit: 200 })
  const files = useVaultFiles()
  const storage = useVaultStorage()
  const [search, setSearch] = useState("")
  const query = useDeferredValue(search.trim().toLocaleLowerCase(locale))
  const [editing, setEditing] = useState<VaultEntry | "new" | null>(null)

  const visible = useMemo(
    () =>
      (entries.data?.entries ?? []).filter(
        (entry) =>
          !query ||
          `${entry.title} ${entry.tags.join(" ")}`
            .toLocaleLowerCase(locale)
            .includes(query)
      ),
    [locale, query, entries.data?.entries]
  )

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="text-h1">{t("Brankas", "Vault")}</h1>
          <p className="max-w-[70ch] text-muted-foreground">
            {t(
              "Data yang kamu sembunyikan dari orang lain — disimpan terpisah dan tidak ikut terbaca waktu Satsy mencari hal lain.",
              "Data you keep private — stored separately and excluded when Satsy searches for anything else."
            )}
          </p>
        </div>
        <Button
          className="min-h-12 w-full sm:w-auto"
          onClick={() => setEditing("new")}
        >
          <PlusIcon data-icon="inline-start" />
          {t("Simpan ke brankas", "Save to vault")}
        </Button>
      </header>

      {/*
        F07 §4 minta ini dinyatakan terbuka, bukan disembunyikan di halaman
        keamanan: janji keamanan yang tidak bisa ditepati lebih berbahaya
        daripada tidak menawarkan fiturnya sama sekali.
      */}
      <Alert>
        <ShieldIcon />
        <AlertTitle>
          {t("Sejauh mana ini aman", "How secure is this?")}
        </AlertTitle>
        <AlertDescription>
          {t(
            "Isinya dienkripsi terpisah, tidak pernah muncul di pengingat, dan tidak ikut terambil waktu Satsy mencari hal lain. Tapi ini bukan enkripsi ujung ke ujung: kuncinya ada di Satsy, dan waktu kamu menanyakan isinya, isinya diproses untuk menjawab. Setiap pembukaan tercatat.",
            "Content is encrypted separately, never appears in reminders, and is excluded from ordinary searches. This is not end-to-end encryption: Satsy holds the key and processes content when you ask for it. Every opening is logged."
          )}
        </AlertDescription>
      </Alert>

      <Tabs defaultValue="entries">
        <TabsList>
          <TabsTrigger value="entries">
            {t("Catatan rahasia", "Secret notes")}
            {entries.data ? ` (${entries.data.total})` : ""}
          </TabsTrigger>
          <TabsTrigger value="files">
            {t("Berkas", "Files")}
            {files.data ? ` (${files.data.total})` : ""}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="entries" className="flex flex-col gap-6 pt-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <InputGroup className="min-h-12 w-full sm:max-w-sm">
              <InputGroupAddon>
                <SearchIcon />
              </InputGroupAddon>
              <InputGroupInput
                aria-label={t("Cari di brankas", "Search the vault")}
                placeholder={t(
                  "Cari judul atau tag…",
                  "Search titles or tags…"
                )}
                maxLength={200}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </InputGroup>
            <p className="text-sm text-muted-foreground" aria-live="polite">
              {/* Pencarian hanya menyentuh judul dan tag — isinya memang tidak
                  ada di sisi ini untuk dicari. */}
              {t(
                "Pencarian cuma menyentuh judul dan tag",
                "Search only checks titles and tags"
              )}
            </p>
          </div>

          {entries.isPending ? (
            <Loading />
          ) : visible.length === 0 ? (
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <LockIcon />
                </EmptyMedia>
                <EmptyTitle>
                  {query
                    ? t("Nggak ada yang cocok", "No matches")
                    : t("Brankasmu masih kosong", "Your vault is empty")}
                </EmptyTitle>
                <EmptyDescription>
                  {query
                    ? t(
                        "Coba kata kunci lain — pencarian di sini hanya melihat judul dan tag.",
                        "Try another keyword — vault search only checks titles and tags."
                      )
                    : t(
                        "Kirim saja ke Satsy di chat: “simpen nomor rekening BCA aku, ini rahasia ya”.",
                        "Tell Satsy in chat: “save my bank account number, this is private”."
                      )}
                </EmptyDescription>
              </EmptyHeader>
              {!query && (
                <EmptyContent>
                  <Mascot pose="documents" size={112} />
                  <Button
                    className="min-h-12"
                    onClick={() => setEditing("new")}
                  >
                    <PlusIcon data-icon="inline-start" />
                    {t("Simpan yang pertama", "Save your first entry")}
                  </Button>
                </EmptyContent>
              )}
            </Empty>
          ) : (
            <div className="columns-1 gap-4 sm:columns-2 lg:columns-3">
              {visible.map((entry) => (
                <VaultEntryCard
                  key={entry.id}
                  entry={entry}
                  onEdit={setEditing}
                />
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="files" className="flex flex-col gap-6 pt-6">
          {storage.data && <StorageMeter storage={storage.data} />}

          {files.isPending ? (
            <Loading />
          ) : (files.data?.attachments.length ?? 0) === 0 ? (
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <LockIcon />
                </EmptyMedia>
                <EmptyTitle>
                  {t("Belum ada berkas di brankas", "No files in the vault")}
                </EmptyTitle>
                <EmptyDescription>
                  {t(
                    "Foto KTP, salinan kontrak, atau dokumen lain yang Satsy anggap sensitif akan muncul di sini.",
                    "Identity documents, contract copies, and other files Satsy considers sensitive will appear here."
                  )}
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <ul className="flex flex-col gap-3">
              {files.data!.attachments.map((file) => (
                <VaultFileRow key={file.id} file={file} />
              ))}
            </ul>
          )}
        </TabsContent>
      </Tabs>

      {editing && (
        <VaultEditor
          entry={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  )
}

function StorageMeter({
  storage,
}: {
  storage: { usedBytes: number; limitBytes: number; fileCount: number }
}) {
  const { t } = useI18n()
  // Paket gratis tidak menyimpan berkas sama sekali (F07 §5), jadi meter
  // pemakaian tidak punya arti di sana — yang berguna adalah alasannya.
  if (storage.limitBytes === 0) {
    return (
      <Alert>
        <LockOpenIcon />
        <AlertTitle>
          {t(
            "Berkas tidak disimpan di paket gratis",
            "Files are not stored on the free plan"
          )}
        </AlertTitle>
        <AlertDescription>
          {t(
            "Isinya tetap dibaca dan diingat, tapi filenya sendiri tidak disimpan — jadi tidak ada yang bisa diunduh lagi nanti. Upgrade ke Pro untuk menyimpan sampai",
            "Content is still read and remembered, but the file itself is not stored. Upgrade to Pro to store up to"
          )}{" "}
          {formatBytes(15 * 1024 ** 3)}.
        </AlertDescription>
      </Alert>
    )
  }

  const percent = Math.min(
    100,
    Math.round((storage.usedBytes / storage.limitBytes) * 100)
  )

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-label text-foreground">
          {t("Penyimpanan berkas", "File storage")}
        </span>
        <span className="text-caption text-muted-foreground">
          {formatBytes(storage.usedBytes)} {t("dari", "of")}{" "}
          {formatBytes(storage.limitBytes)} · {storage.fileCount}{" "}
          {t("berkas", "files")}
        </span>
      </div>
      <Progress
        value={percent}
        aria-label={t("Penyimpanan berkas", "File storage")}
      />
    </div>
  )
}

function VaultFileRow({ file }: { file: Attachment }) {
  const { t } = useI18n()
  const open = useOpenVaultFile()
  const setVault = useSetFileVault()

  async function download() {
    const link = await open.mutateAsync(file.id).catch(() => null)

    if (link) window.open(link.url, "_blank", "noopener,noreferrer")
  }

  return (
    <li className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card px-5 py-4 shadow-card">
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex items-center gap-2">
          <LockIcon className="size-4 shrink-0 text-muted-foreground" />
          <p className="truncate text-label">{file.filename}</p>
        </div>
        <p className="text-caption text-muted-foreground">
          {formatBytes(file.sizeBytes)} · {formatDate(file.createdAt)}
        </p>
      </div>

      <div className="flex items-center gap-2">
        {file.downloadable ? (
          <Button
            variant="outline"
            className="min-h-11"
            disabled={open.isPending}
            onClick={download}
          >
            {open.isPending ? (
              <Spinner />
            ) : (
              <ExternalLinkIcon data-icon="inline-start" />
            )}
            {t("Buka", "Open")}
          </Button>
        ) : (
          <Badge variant="outline">{t("Tidak tersimpan", "Not stored")}</Badge>
        )}
        {/* Undo untuk penandaan otomatis yang meleset (F07 §8). */}
        <Button
          variant="ghost"
          className="min-h-11"
          disabled={setVault.isPending}
          onClick={() => setVault.mutate({ id: file.id, isVault: false })}
        >
          <LockOpenIcon data-icon="inline-start" />
          {t("Keluarkan", "Remove")}
        </Button>
      </div>
    </li>
  )
}

function Loading() {
  return (
    <div className="flex flex-col gap-3">
      {[0, 1, 2].map((row) => (
        <Skeleton key={row} className="h-24 w-full rounded-2xl" />
      ))}
    </div>
  )
}
