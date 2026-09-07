"use client"

import { useEffect, useState } from "react"
import {
  CopyIcon,
  EllipsisIcon,
  EyeIcon,
  EyeOffIcon,
  LockIcon,
  PencilIcon,
  Trash2Icon,
} from "lucide-react"
import { toast } from "sonner"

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
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Spinner } from "@/components/ui/spinner"
import { useDeleteVaultEntry, useOpenVaultEntry } from "@/hooks/use-vault"
import type { VaultEntry } from "@/lib/api/types"
import { formatDate } from "@/lib/format"
import { useI18n } from "@/components/locale-provider"

/**
 * Isi yang sudah dibuka menutup sendiri setelah ini. Brankas yang dibuka lalu
 * ditinggal di layar kantor bukan brankas — dan tidak ada momen "selesai
 * membaca" yang bisa ditangkap kode, jadi waktu yang jadi penggantinya.
 */
const HIDE_AFTER_MS = 60_000

export function VaultEntryCard({
  entry,
  onEdit,
}: {
  entry: VaultEntry
  onEdit: (entry: VaultEntry) => void
}) {
  const { locale, t } = useI18n()
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [revealed, setRevealed] = useState<string | null>(null)
  const open = useOpenVaultEntry()
  const remove = useDeleteVaultEntry()

  useEffect(() => {
    if (revealed === null) return

    const timer = setTimeout(() => setRevealed(null), HIDE_AFTER_MS)

    return () => clearTimeout(timer)
  }, [revealed])

  async function reveal() {
    const opened = await open.mutateAsync(entry.id).catch(() => null)

    if (opened) {
      setRevealed(opened.content)
      setConfirmOpen(false)
    }
  }

  async function copy() {
    if (revealed === null) return

    try {
      await navigator.clipboard.writeText(revealed)
      toast.success(t("Disalin", "Copied"))
    } catch {
      toast.error(
        t(
          "Browser-nya nggak ngizinin salin otomatis.",
          "Your browser did not allow automatic copying."
        )
      )
    }
  }

  return (
    <>
      <article className="mb-4 break-inside-avoid overflow-hidden rounded-2xl border border-border bg-card shadow-card">
        <div className="px-5 pt-5 pb-4">
          <div className="flex items-start justify-between gap-3">
            <h2 className="text-h3 break-words">{entry.title}</h2>
            <Badge variant="secondary" className="shrink-0">
              <LockIcon data-icon="inline-start" />
              {t("Brankas", "Vault")}
            </Badge>
          </div>

          {entry.tags.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {entry.tags.map((tag) => (
                <Badge key={tag} variant="outline">
                  {tag}
                </Badge>
              ))}
            </div>
          )}

          {revealed === null ? (
            <p className="mt-3 text-sm text-faint-foreground">
              {t(
                "Isinya disembunyikan. Buka kalau memang lagi butuh.",
                "Content is hidden. Open it only when you need it."
              )}
            </p>
          ) : (
            <p className="mt-3 rounded-xl bg-muted px-4 py-3 text-sm leading-relaxed break-words whitespace-pre-wrap">
              {revealed}
            </p>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-border px-5 py-2">
          {revealed === null ? (
            <Button
              variant="ghost"
              className="-ml-2 min-h-11"
              disabled={open.isPending}
              onClick={() => setConfirmOpen(true)}
            >
              {open.isPending ? (
                <Spinner />
              ) : (
                <EyeIcon data-icon="inline-start" />
              )}
              {t("Buka isinya", "Open content")}
            </Button>
          ) : (
            <div className="-ml-2 flex items-center gap-1">
              <Button
                variant="ghost"
                className="min-h-11"
                onClick={() => setRevealed(null)}
              >
                <EyeOffIcon data-icon="inline-start" />
                {t("Sembunyikan", "Hide")}
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="size-11"
                aria-label={t("Salin isi", "Copy content")}
                onClick={copy}
              >
                <CopyIcon />
              </Button>
            </div>
          )}

          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-11 shrink-0"
                  aria-label={t(
                    `Aksi: ${entry.title}`,
                    `Actions: ${entry.title}`
                  )}
                />
              }
            >
              <EllipsisIcon />
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="w-52 max-w-[calc(100vw-2rem)]"
            >
              <DropdownMenuGroup>
                <DropdownMenuItem
                  className="min-h-12 gap-3 px-3"
                  onClick={() => onEdit(entry)}
                >
                  <PencilIcon />
                  {t("Edit isi", "Edit content")}
                </DropdownMenuItem>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuItem
                  variant="destructive"
                  className="min-h-12 gap-3 px-3"
                  onClick={() => setConfirmDelete(true)}
                >
                  <Trash2Icon />
                  {t("Hapus dari brankas", "Delete from vault")}
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <p className="border-t border-border px-5 py-2 text-xs text-muted-foreground">
          {t("Diperbarui", "Updated")}{" "}
          {formatDate(entry.updatedAt, undefined, locale)}
        </p>
      </article>

      {/* F07 §4: yang di brankas perlu konfirmasi ulang sebelum tampil. */}
      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("Tampilkan isinya?", "Show the content?")}
            </AlertDialogTitle>
            <AlertDialogDescription className="break-words">
              {entry.title}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <p className="text-sm text-muted-foreground">
            {t(
              "Isinya akan tampil di layar dan tersembunyi lagi setelah satu menit. Setiap pembukaan tercatat di riwayat akunmu.",
              "The content will appear on screen and hide again after one minute. Every opening is recorded in your account history."
            )}
          </p>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-12" disabled={open.isPending}>
              {t("Batal", "Cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              className="min-h-12"
              disabled={open.isPending}
              onClick={(event) => {
                event.preventDefault()
                void reveal()
              }}
            >
              {open.isPending && <Spinner />}
              {t("Tampilkan", "Show")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("Hapus dari brankas?", "Delete from vault?")}
            </AlertDialogTitle>
            <AlertDialogDescription className="break-words">
              {entry.title}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <p className="text-sm text-muted-foreground">
            {t(
              "Isinya ikut terhapus dan nggak bisa dikembalikan dari sini.",
              "Its content will be deleted and cannot be restored here."
            )}
          </p>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-12" disabled={remove.isPending}>
              {t("Batal", "Cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              className="min-h-12"
              disabled={remove.isPending}
              onClick={() =>
                remove.mutate(entry.id, {
                  onSuccess: () => setConfirmDelete(false),
                })
              }
            >
              {t("Hapus", "Delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
