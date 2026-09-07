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
import {
  useDeleteVaultEntry,
  useOpenVaultEntry,
} from "@/hooks/use-vault"
import type { VaultEntry } from "@/lib/api/types"
import { formatDate } from "@/lib/format"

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
      toast.success("Disalin")
    } catch {
      toast.error("Browser-nya nggak ngizinin salin otomatis.")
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
              Brankas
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
              Isinya disembunyikan. Buka kalau memang lagi butuh.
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
              className="min-h-11 -ml-2"
              disabled={open.isPending}
              onClick={() => setConfirmOpen(true)}
            >
              {open.isPending ? <Spinner /> : <EyeIcon data-icon="inline-start" />}
              Buka isinya
            </Button>
          ) : (
            <div className="-ml-2 flex items-center gap-1">
              <Button
                variant="ghost"
                className="min-h-11"
                onClick={() => setRevealed(null)}
              >
                <EyeOffIcon data-icon="inline-start" />
                Sembunyikan
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="size-11"
                aria-label="Salin isi"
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
                  aria-label={`Aksi: ${entry.title}`}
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
                  Edit isi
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
                  Hapus dari brankas
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <p className="border-t border-border px-5 py-2 text-xs text-muted-foreground">
          Diperbarui {formatDate(entry.updatedAt)}
        </p>
      </article>

      {/* F07 §4: yang di brankas perlu konfirmasi ulang sebelum tampil. */}
      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Tampilkan isinya?</AlertDialogTitle>
            <AlertDialogDescription className="break-words">
              {entry.title}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <p className="text-sm text-muted-foreground">
            Isinya akan tampil di layar dan tersembunyi lagi setelah satu menit.
            Setiap pembukaan tercatat di riwayat akunmu.
          </p>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-12" disabled={open.isPending}>
              Batal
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
              Tampilkan
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus dari brankas?</AlertDialogTitle>
            <AlertDialogDescription className="break-words">
              {entry.title}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <p className="text-sm text-muted-foreground">
            Isinya ikut terhapus dan nggak bisa dikembalikan dari sini.
          </p>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-12" disabled={remove.isPending}>
              Batal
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
              Hapus
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
