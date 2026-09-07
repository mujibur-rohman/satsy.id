"use client"

import { useState } from "react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import { useCreateNote, useUpdateNote } from "@/hooks/use-notes"
import type { MemoryNote } from "@/lib/api/types"
import { useI18n } from "@/components/locale-provider"

export function NoteEditor({
  note,
  onClose,
}: {
  note?: MemoryNote
  onClose: () => void
}) {
  const { t } = useI18n()
  const create = useCreateNote()
  const update = useUpdateNote()
  const [title, setTitle] = useState(note?.title ?? "")
  const [content, setContent] = useState(note?.content ?? "")
  const busy = create.isPending || update.isPending

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    const input = { title: title.trim(), content }

    try {
      if (note) await update.mutateAsync({ id: note.id, ...input })
      else await create.mutateAsync(input)
      onClose()
    } catch {
      // Mutation hooks keep the draft open and show the API message.
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose()
      }}
    >
      <DialogContent
        className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl"
        showCloseButton={false}
      >
        <DialogHeader>
          <DialogTitle>
            {note
              ? t("Edit catatan", "Edit note")
              : t("Catatan baru", "New note")}
          </DialogTitle>
          <DialogDescription>
            {t(
              "Simpan ide, detail, atau hal kecil yang ingin kamu ingat.",
              "Save an idea, detail, or small thing you want to remember."
            )}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-6">
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="note-title">
                {t("Judul", "Title")}
              </FieldLabel>
              <Input
                id="note-title"
                autoFocus
                required
                maxLength={500}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder={t(
                  "Misalnya, ide konten minggu depan",
                  "For example, next week's content idea"
                )}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="note-body">
                {t("Isi catatan", "Note content")}
              </FieldLabel>
              <Textarea
                id="note-body"
                maxLength={20000}
                value={content}
                onChange={(event) => setContent(event.target.value)}
                placeholder={t(
                  "Tulis apa pun yang ingin kamu simpan…",
                  "Write anything you want to keep…"
                )}
                className="min-h-64 resize-y leading-relaxed sm:min-h-80"
              />
            </Field>
          </FieldGroup>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
            <Button
              type="button"
              variant="outline"
              className="min-h-12"
              disabled={busy}
              onClick={onClose}
            >
              {t("Batal", "Cancel")}
            </Button>
            <Button
              type="submit"
              className="min-h-12"
              disabled={busy || !title.trim()}
            >
              {busy && <Spinner />}
              {t("Simpan catatan", "Save note")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
