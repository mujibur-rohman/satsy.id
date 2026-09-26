"use client"

import { useState } from "react"
import Link from "next/link"
import { ArrowUpRightIcon, NotebookPenIcon } from "lucide-react"
import { useI18n } from "@/components/locale-provider"
import { Button, buttonVariants } from "@/components/ui/button"
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardAction,
} from "@/components/ui/card"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Textarea } from "@/components/ui/textarea"
import { useCreateNote, useNotes } from "@/hooks/use-notes"
import { ROUTES } from "@/lib/routes"
import { cn } from "@/lib/utils"
import type { MemoryNote } from "@/lib/api/types"
import { NoteEditor } from "./note-editor"
import { AgendaLoading, AgendaError } from "./agenda-feedback"

export function DashboardNotes({
  zone,
  compact = false,
}: {
  zone: string
  compact?: boolean
}) {
  const { locale, t } = useI18n()
  const [draft, setDraft] = useState("")
  const [editing, setEditing] = useState<MemoryNote | null>(null)
  const notes = useNotes({ limit: 2 })
  const save = useCreateNote()
  async function submit(event: React.FormEvent) {
    event.preventDefault()
    const content = draft.trim()
    if (!content || save.isPending) return
    try {
      await save.mutateAsync({
        title: content.split("\n")[0].slice(0, 80),
        content,
      })
      setDraft("")
    } catch {
      /* The hook reports the error; keep the user's draft. */
    }
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2 className="flex items-center gap-2">
            <NotebookPenIcon className="size-5 text-primary-text" />
            {t("Catatan cepat", "Quick notes")}
          </h2>
        </CardTitle>
        <CardDescription>
          {t(
            "Tuangkan ide dulu, rapikan nanti.",
            "Capture the idea. Organize it later."
          )}
        </CardDescription>
        <CardAction>
          <Link
            href={ROUTES.notes}
            aria-label={t("Semua catatan", "All notes")}
            className={buttonVariants({ variant: "text", iconOnly: true })}
          >
            <ArrowUpRightIcon />
          </Link>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <form onSubmit={submit} className="flex flex-col gap-3">
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="dashboard-note" className="sr-only">
                {t("Isi catatan cepat", "Quick note content")}
              </FieldLabel>
              <Textarea
                id="dashboard-note"
                value={draft}
                disabled={save.isPending}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={20000}
                placeholder={t(
                  "Ketik ide atau hal yang ingin kamu ingat…",
                  "An idea, a detail, something to remember…"
                )}
                className={cn("resize-y", compact ? "min-h-24" : "min-h-32")}
              />
            </Field>
          </FieldGroup>
          <div
            className={cn(
              "flex flex-wrap items-center justify-between gap-3",
              compact && "flex-col items-start"
            )}
          >
            <p className="text-xs text-muted-foreground">
              {t(
                `${draft.length} karakter · Disimpan ke Catatan setelah klik Simpan`,
                `${draft.length} characters · Saved to Notes when you click Save`
              )}
            </p>
            <Button
              type="submit"
              variant="light"
              disabled={!draft.trim() || save.isPending}
            >
              {save.isPending
                ? t("Menyimpan…", "Saving…")
                : t("Simpan memo", "Save note")}
            </Button>
          </div>
        </form>
        {compact ? null : notes.isPending ? (
          <AgendaLoading />
        ) : notes.isError ? (
          <AgendaError retry={() => void notes.refetch()} />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {notes.data.notes.map((note) => (
              <button
                key={note.id}
                onClick={() => setEditing(note)}
                className="flex min-w-0 flex-col gap-2 rounded-lg bg-secondary/50 p-4 text-left transition-colors hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring"
              >
                <span className="line-clamp-1 font-medium">{note.title}</span>
                <span className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                  {note.content}
                </span>
                <span className="mt-1 text-xs text-muted-foreground">
                  {new Date(note.updatedAt).toLocaleDateString(locale, {
                    timeZone: zone,
                    day: "numeric",
                    month: "short",
                  })}
                </span>
              </button>
            ))}
          </div>
        )}
      </CardContent>
      {editing && (
        <NoteEditor
          key={editing.id}
          note={editing}
          onClose={() => setEditing(null)}
        />
      )}
    </Card>
  )
}
