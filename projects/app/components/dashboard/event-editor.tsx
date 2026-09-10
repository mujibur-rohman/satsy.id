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
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useCreateItem, useUpdateItem } from "@/hooks/use-items"
import { inputToUtc, localInput } from "@/lib/agenda"
import type { Item } from "@/lib/api/types"
import { useI18n } from "@/components/locale-provider"

export function EventEditor({
  item,
  day,
  zone,
  onClose,
}: {
  item?: Item
  day: string
  zone: string
  onClose: () => void
}) {
  const { t } = useI18n()
  const create = useCreateItem()
  const update = useUpdateItem()
  const startValue = item?.dueAt
    ? localInput(new Date(item.dueAt), zone)
    : `${day}T09:00`
  const endValue = item?.endsAt
    ? localInput(new Date(item.endsAt), zone)
    : `${day}T10:00`
  const [title, setTitle] = useState(item?.title ?? "")
  const [body, setBody] = useState(item?.body ?? "")
  const [start, setStart] = useState(startValue)
  const [end, setEnd] = useState(endValue)
  const [allDay, setAllDay] = useState(item?.allDay ?? false)
  const [leadMinutes, setLeadMinutes] = useState(
    item?.leadMinutes ? String(item.leadMinutes) : ""
  )
  const busy = create.isPending || update.isPending

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    let dueAt: string
    let endsAt: string
    try {
      dueAt = inputToUtc(allDay ? `${start.slice(0, 10)}T00:00` : start, zone)
      endsAt = inputToUtc(
        allDay ? `${nextDay(start.slice(0, 10))}T00:00` : end,
        zone
      )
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
    try {
      const input = {
        title: title.trim(),
        body,
        dueAt,
        endsAt,
        allDay,
        leadMinutes: parsedLead,
      }
      if (item) await update.mutateAsync({ id: item.id, ...input })
      else await create.mutateAsync({ kind: "event", ...input })
      onClose()
    } catch {
      // Mutation hooks already show the API message; preserve the form values.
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
            <Field>
              <FieldLabel>{t("Durasi acara", "Event duration")}</FieldLabel>
              <ToggleGroup
                variant="outline"
                value={[allDay ? "all-day" : "timed"]}
                onValueChange={(value) =>
                  value[0] && setAllDay(value[0] === "all-day")
                }
                className="w-full"
              >
                <ToggleGroupItem value="timed" className="min-h-12 flex-1">
                  {t("Pakai jam", "Specific time")}
                </ToggleGroupItem>
                <ToggleGroupItem value="all-day" className="min-h-12 flex-1">
                  {t("Sepanjang hari", "All day")}
                </ToggleGroupItem>
              </ToggleGroup>
            </Field>
            {allDay ? (
              <Field>
                <FieldLabel htmlFor="event-day">
                  {t("Tanggal", "Date")}
                </FieldLabel>
                <Input
                  id="event-day"
                  type="date"
                  required
                  value={start.slice(0, 10)}
                  onChange={(event) => setStart(`${event.target.value}T09:00`)}
                />
              </Field>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="event-start">
                    {t("Mulai", "Starts")}
                  </FieldLabel>
                  <Input
                    id="event-start"
                    type="datetime-local"
                    required
                    value={start}
                    onChange={(e) => setStart(e.target.value)}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="event-end">
                    {t("Selesai", "Ends")}
                  </FieldLabel>
                  <Input
                    id="event-end"
                    type="datetime-local"
                    required
                    value={end}
                    onChange={(e) => setEnd(e.target.value)}
                  />
                </Field>
              </div>
            )}
            <FieldDescription>
              {t("Zona waktu", "Timezone")}: {zone}
            </FieldDescription>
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
              {t("Simpan acara", "Save event")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function nextDay(day: string) {
  const date = new Date(`${day}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + 1)
  return date.toISOString().slice(0, 10)
}
