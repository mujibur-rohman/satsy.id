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
import { useI18n } from "@/components/locale-provider"
import { useCreateItem, useUpdateItem } from "@/hooks/use-items"
import { inputToUtc, localInput } from "@/lib/agenda"
import type { Item } from "@/lib/api/types"
import {
  scheduleFromStored,
  storedFromSchedule,
  type EventSchedule,
} from "@/lib/event-schedule"
import { MAX_TAGS, MAX_TAG_LENGTH, parseTags } from "@/lib/tags"
import { EventScheduleFields } from "./event-schedule-fields"

export interface EventDraft {
  /** Wall clock in the account timezone: `YYYY-MM-DDTHH:mm`. */
  start: string
  end: string
  allDay: boolean
}

export function EventEditor({
  item,
  draft,
  zone,
  onClose,
}: {
  item?: Item
  /** Where a new event starts out — usually the range someone dragged. */
  draft?: EventDraft
  zone: string
  onClose: () => void
}) {
  const { t } = useI18n()
  const create = useCreateItem()
  const update = useUpdateItem()

  const [title, setTitle] = useState(item?.title ?? "")
  const [body, setBody] = useState(item?.body ?? "")
  const [tags, setTags] = useState(item?.tags.join(", ") ?? "")
  const [leadMinutes, setLeadMinutes] = useState(
    item?.leadMinutes ? String(item.leadMinutes) : ""
  )
  const [schedule, setSchedule] = useState(() =>
    initialSchedule(item, draft, zone)
  )
  const busy = create.isPending || update.isPending

  async function submit(event: React.FormEvent) {
    event.preventDefault()

    const range = storedFromSchedule(schedule)
    let dueAt: string
    let endsAt: string
    try {
      dueAt = inputToUtc(range.start, zone)
      endsAt = inputToUtc(range.end, zone)
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t(
              "Periksa tanggal dan jam acara.",
              "Check the event date and time."
            )
      )
      return
    }

    if (Date.parse(endsAt) <= Date.parse(dueAt)) {
      toast.error(
        t(
          "Waktu selesai harus setelah waktu mulai.",
          "The end time must be after the start time."
        )
      )
      return
    }

    const parsedLead = leadMinutes ? Number(leadMinutes) : null
    if (
      parsedLead !== null &&
      (!Number.isInteger(parsedLead) || parsedLead < 1 || parsedLead > 10080)
    ) {
      toast.error(
        t(
          "Ancang-ancang harus antara 1 menit dan 7 hari.",
          "Advance notice must be between 1 minute and 7 days."
        )
      )
      return
    }

    const parsedTags = parseTags(tags)
    if (!parsedTags) {
      toast.error(
        t(
          `Maksimal ${MAX_TAGS} kategori, masing-masing ${MAX_TAG_LENGTH} karakter.`,
          `Use at most ${MAX_TAGS} categories, up to ${MAX_TAG_LENGTH} characters each.`
        )
      )
      return
    }

    try {
      const input = {
        title: title.trim(),
        body,
        dueAt,
        endsAt,
        allDay: schedule.allDay,
        leadMinutes: parsedLead,
        tags: parsedTags,
      }
      if (item) await update.mutateAsync({ id: item.id, ...input })
      else await create.mutateAsync({ kind: "event", ...input })
      onClose()
    } catch {
      // The mutation hooks keep the draft open and present the API error.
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
        className="max-h-[90dvh] overflow-y-auto sm:max-w-lg"
        showCloseButton={false}
      >
        <DialogHeader>
          <DialogTitle>
            {item
              ? t("Edit acara", "Edit event")
              : t("Acara baru", "New event")}
          </DialogTitle>
          <DialogDescription>
            {t(
              "Atur waktunya, detail lain bisa ditambahkan nanti.",
              "Set the time; other details can be added later."
            )}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-6">
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="event-title">
                {t("Nama acara", "Event name")}
              </FieldLabel>
              <Input
                id="event-title"
                autoFocus
                required
                maxLength={500}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t(
                  "Misalnya, presentasi proyek",
                  "For example, project presentation"
                )}
              />
            </Field>

            <EventScheduleFields
              value={schedule}
              zone={zone}
              onChange={setSchedule}
            />

            <Field>
              <FieldLabel htmlFor="event-category">
                {t("Kategori (opsional)", "Category (optional)")}
              </FieldLabel>
              <Input
                id="event-category"
                value={tags}
                onChange={(event) => setTags(event.target.value)}
                placeholder={t("Kerja, Pribadi", "Work, Personal")}
              />
            </Field>

            <Field>
              <FieldLabel htmlFor="event-lead-minutes">
                {t(
                  "Ingatkan sebelum mulai (opsional)",
                  "Remind before start (optional)"
                )}
              </FieldLabel>
              <Input
                id="event-lead-minutes"
                type="number"
                inputMode="numeric"
                min={1}
                max={10080}
                value={leadMinutes}
                onChange={(event) => setLeadMinutes(event.target.value)}
                placeholder={t("Menit, misalnya 15", "Minutes, for example 15")}
              />
              <FieldDescription>
                {t(
                  "Kosongkan jika tidak perlu notifikasi sebelum acara.",
                  "Leave empty if no advance notification is needed."
                )}
              </FieldDescription>
            </Field>

            <Field>
              <FieldLabel htmlFor="event-notes">
                {t("Catatan (opsional)", "Notes (optional)")}
              </FieldLabel>
              <Textarea
                id="event-notes"
                maxLength={20000}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder={t(
                  "Lokasi, tautan rapat, atau hal yang perlu disiapkan",
                  "Location, meeting link, or anything to prepare"
                )}
              />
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
              {t("Simpan acara", "Save event")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function initialSchedule(
  item: Item | undefined,
  draft: EventDraft | undefined,
  zone: string
): EventSchedule {
  if (!item?.dueAt) return scheduleFromStored(draft ?? blankDraft())

  return scheduleFromStored({
    start: localInput(new Date(item.dueAt), zone),
    end: item.endsAt
      ? localInput(new Date(item.endsAt), zone)
      : localInput(new Date(item.dueAt), zone),
    allDay: item.allDay,
  })
}

function blankDraft(): EventDraft {
  const day = new Date().toISOString().slice(0, 10)
  return { start: `${day}T09:00`, end: `${day}T10:00`, allDay: false }
}
