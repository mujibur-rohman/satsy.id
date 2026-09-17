"use client"

import { useState } from "react"
import { EllipsisIcon, PencilIcon, Trash2Icon } from "lucide-react"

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
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useDeleteNote } from "@/hooks/use-notes"
import { useI18n } from "@/components/locale-provider"
import type { MemoryNote } from "@/lib/api/types"
import { formatDate } from "@/lib/format"

const MEMORY_KIND_LABELS: Record<MemoryNote["kind"], string> = {
  fact: "Fakta",
  preference: "Preferensi",
  document_chunk: "Dokumen",
  event_log: "Riwayat",
  note: "Catatan",
}

export function NoteCard({
  note,
  onEdit,
}: {
  note: MemoryNote
  onEdit: (note: MemoryNote) => void
}) {
  const { locale, t } = useI18n()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const remove = useDeleteNote()

  return (
    <>
      <article className="mb-4 break-inside-avoid overflow-hidden rounded-2xl border border-border bg-card shadow-card">
        <button
          type="button"
          className="block w-full px-5 pt-5 pb-4 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
          onClick={() => onEdit(note)}
          aria-label={t(
            `Buka catatan: ${note.title}`,
            `Open note: ${note.title}`
          )}
        >
          <div className="flex items-start justify-between gap-3">
            <h2 className="text-h3 break-words">{note.title}</h2>
            <Badge variant="light" className="shrink-0">
              {locale === "en-US"
                ? (
                    {
                      fact: "Fact",
                      preference: "Preference",
                      document_chunk: "Document",
                      event_log: "History",
                      note: "Note",
                    } as Record<MemoryNote["kind"], string>
                  )[note.kind]
                : MEMORY_KIND_LABELS[note.kind]}
            </Badge>
          </div>
          {note.tags.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {note.tags.map((tag) => (
                <Badge key={tag} variant="outline" className="max-w-full">
                  <span className="truncate">#{tag}</span>
                </Badge>
              ))}
            </div>
          )}
          {note.content && note.content.trim() !== note.title.trim() ? (
            <p className="mt-3 line-clamp-8 text-sm leading-relaxed break-words whitespace-pre-wrap text-muted-foreground">
              {note.content}
            </p>
          ) : !note.content ? (
            <p className="mt-3 text-sm text-faint-foreground">
              {t(
                "Catatan ini belum punya isi.",
                "This note has no content yet."
              )}
            </p>
          ) : null}
        </button>
        <div className="flex items-center justify-between gap-3 border-t border-border px-5 py-2">
          <p className="text-xs text-muted-foreground">
            {t("Diperbarui", "Updated")}{" "}
            {formatDate(note.updatedAt, undefined, locale)}
          </p>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="text"
                  iconOnly
                  className="size-11 shrink-0"
                  aria-label={t(
                    `Aksi: ${note.title}`,
                    `Actions: ${note.title}`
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
                  onClick={() => onEdit(note)}
                >
                  <PencilIcon />
                  {t("Edit catatan", "Edit note")}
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
                  {t("Hapus catatan", "Delete note")}
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </article>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("Hapus catatan?", "Delete note?")}
            </AlertDialogTitle>
            <AlertDialogDescription className="break-words">
              {note.title}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <p className="text-sm text-muted-foreground">
            {t(
              "Catatan akan dihapus dari daftar.",
              "The note will be removed from the list."
            )}
          </p>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-12" disabled={remove.isPending}>
              {t("Batal", "Cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              variant="light"
              color="error"
              className="min-h-12"
              disabled={remove.isPending}
              onClick={() =>
                remove.mutate(note.id, {
                  onSuccess: () => setConfirmDelete(false),
                })
              }
            >
              {t("Hapus catatan", "Delete note")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
