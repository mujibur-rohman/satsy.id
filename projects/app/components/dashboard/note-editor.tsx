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

export function NoteEditor({
  note,
  onClose,
}: {
  note?: MemoryNote
  onClose: () => void
}) {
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
          <DialogTitle>{note ? "Edit catatan" : "Catatan baru"}</DialogTitle>
          <DialogDescription>
            Simpan ide, detail, atau hal kecil yang ingin kamu ingat.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-6">
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="note-title">Judul</FieldLabel>
              <Input
                id="note-title"
                autoFocus
                required
                maxLength={500}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Misalnya, ide konten minggu depan"
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="note-body">Isi catatan</FieldLabel>
              <Textarea
                id="note-body"
                maxLength={20000}
                value={content}
                onChange={(event) => setContent(event.target.value)}
                placeholder="Tulis apa pun yang ingin kamu simpan…"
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
              Batal
            </Button>
            <Button
              type="submit"
              className="min-h-12"
              disabled={busy || !title.trim()}
            >
              {busy && <Spinner />}
              Simpan catatan
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
