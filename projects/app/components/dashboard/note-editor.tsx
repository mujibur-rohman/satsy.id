"use client"

import { useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { useCreateNote, useNotes, useUpdateNote } from "@/hooks/use-notes"
import { MAX_TAGS, MAX_TAG_LENGTH, parseTags } from "@/lib/tags"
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
  const known = useNotes({ limit: 200 })
  const [title, setTitle] = useState(note?.title ?? "")
  const [content, setContent] = useState(note?.content ?? "")
  const [labels, setLabels] = useState(note?.tags.join(", ") ?? "")
  const busy = create.isPending || update.isPending
  // The labels already in use, so a second note reuses one instead of coining
  // a near duplicate. Only the ones not on this note are worth offering.
  const chosen = new Set(parseTags(labels) ?? [])
  const suggestions = [
    ...new Set((known.data?.notes ?? []).flatMap((item) => item.tags)),
  ]
    .filter((tag) => !chosen.has(tag))
    .sort()
    .slice(0, 8)

  function addLabel(tag: string) {
    setLabels((current) => (current.trim() ? `${current}, ${tag}` : tag))
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    const tags = parseTags(labels)
    if (!tags) {
      toast.error(
        t(
          `Maksimal ${MAX_TAGS} label, masing-masing ${MAX_TAG_LENGTH} karakter.`,
          `Use at most ${MAX_TAGS} labels, up to ${MAX_TAG_LENGTH} characters each.`
        )
      )
      return
    }
    const input = { title: title.trim(), content, tags }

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
        mobileLayout="sheet"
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
            <Field>
              <FieldLabel htmlFor="note-labels">
                {t("Label (opsional)", "Labels (optional)")}
              </FieldLabel>
              <Input
                id="note-labels"
                value={labels}
                onChange={(event) => setLabels(event.target.value)}
                placeholder={t("Fakta, Keuangan, Ide", "Fact, Finance, Idea")}
              />
              <FieldDescription>
                {t(
                  `Pisahkan dengan koma. Maksimal ${MAX_TAGS} label.`,
                  `Separate with commas. Up to ${MAX_TAGS} labels.`
                )}
              </FieldDescription>
              {suggestions.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {suggestions.map((tag) => (
                    <Button
                      key={tag}
                      type="button"
                      variant="outlined"
                      size="sm"
                      className="h-8 rounded-full px-3 text-xs font-normal"
                      onClick={() => addLabel(tag)}
                    >
                      #{tag}
                    </Button>
                  ))}
                </div>
              )}
            </Field>
          </FieldGroup>
          <div
            data-slot="editor-actions"
            className="grid grid-cols-2 gap-2 sm:flex sm:justify-end"
          >
            <Button
              type="button"
              variant="outlined"
              className="min-h-12"
              disabled={busy}
              onClick={onClose}
            >
              {t("Batal", "Cancel")}
            </Button>
            <Button
              type="submit"
              className="min-h-12"
              loading={busy}
              disabled={busy || !title.trim()}
            >
              {t("Simpan catatan", "Save note")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
