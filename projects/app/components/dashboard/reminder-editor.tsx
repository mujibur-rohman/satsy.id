"use client"

import { useState } from "react"
import { toast } from "sonner"
import { useCreateItem, useItems, useUpdateItem } from "@/hooks/use-items"
import type { Item } from "@/lib/api/types"
import {
  buildRecurrence,
  describeRecurrence,
  displayTime,
  inputToUtc,
  LEAD_OPTIONS,
  localInput,
  parseRecurrence,
  repeatDefaults,
  scheduledAt,
  weekdayOptions,
  WEEKDAY_LABELS,
  type Repeat,
} from "@/lib/agenda"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog"
import {
  Field,
  FieldGroup,
  FieldLabel,
  FieldDescription,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Spinner } from "@/components/ui/spinner"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

/**
 * The four shapes worth a button. A rule the agent wrote that none of them can
 * express — "tiap dua minggu", "Selasa kedua tiap bulan" — keeps its own
 * option so that opening the reminder to fix a typo cannot quietly downgrade
 * its schedule.
 */
const frequencies = [
  { value: "none", label: "Sekali" },
  { value: "daily", label: "Tiap hari" },
  { value: "weekly", label: "Tiap minggu" },
  { value: "monthly", label: "Tiap bulan" },
] as const

export function ReminderEditor({
  item,
  zone,
  onClose,
}: {
  item?: Item
  zone: string
  onClose: () => void
}) {
  const create = useCreateItem()
  const update = useUpdateItem()
  const contacts = useItems({
    kind: ["contact"],
    status: ["active"],
    limit: 200,
  })
  const existingTime = item ? scheduledAt(item) : null
  const [title, setTitle] = useState(item?.title ?? "")
  const [body, setBody] = useState(item?.body ?? "")
  const [due, setDue] = useState(() =>
    localInput(
      existingTime ? new Date(existingTime) : new Date(Date.now() + 3600000),
      zone
    )
  )
  const [repeat, setRepeat] = useState<Repeat>(() =>
    parseRecurrence(item?.recurrence ?? null)
  )
  const [lead, setLead] = useState(item?.leadMinutes ?? 0)
  const [targetContactId, setTargetContactId] = useState<string | null>(
    item?.targetContactId ?? null
  )
  const [until, setUntil] = useState(() =>
    item?.recurrenceUntil
      ? localInput(new Date(item.recurrenceUntil), zone).slice(0, 10)
      : ""
  )
  const busy = create.isPending || update.isPending
  const defaults = repeatDefaults(due)
  // A weekly rule that does not name the chosen day moves the start date, and
  // saying so beforehand is cheaper than surprising someone afterwards.
  const shiftsStart =
    repeat.freq === "weekly" &&
    repeat.days.length > 0 &&
    !repeat.days.includes(defaults.weekday)

  function pickFrequency(value: string) {
    if (value === "weekly")
      setRepeat({ freq: "weekly", days: [defaults.weekday] })
    else if (value === "monthly") setRepeat({ freq: "monthly", day: null })
    else if (value === "daily") setRepeat({ freq: "daily" })
    else setRepeat({ freq: "none" })
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!title.trim() || busy) return
    let dueAt: string
    let recurrenceUntil: string | null = null
    try {
      dueAt = inputToUtc(due, zone)
      // The end date bounds a day, not a moment: "sampai tanggal 30" includes
      // an occurrence on the 30th.
      recurrenceUntil =
        repeat.freq !== "none" && until
          ? inputToUtc(`${until}T23:59`, zone)
          : null
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Periksa tanggal dan jam."
      )
      return
    }
    const changedTime =
      !existingTime || localInput(new Date(existingTime), zone) !== due
    if (changedTime && Date.parse(dueAt) <= Date.now()) {
      toast.error("Pilih waktu pengingat yang belum lewat.")
      return
    }
    if (recurrenceUntil && Date.parse(recurrenceUntil) < Date.parse(dueAt)) {
      toast.error("Tanggal berakhirnya lebih awal dari jadwal pertama.")
      return
    }
    const leadMinutes = lead > 0 ? lead : null
    const recurrence = buildRecurrence(repeat)
    const changedRepeat = recurrence !== (item?.recurrence ?? null)
    const changedUntil =
      recurrenceUntil !== (item?.recurrenceUntil ?? null) &&
      !(recurrenceUntil === null && !item?.recurrenceUntil)
    const selectedContact = contacts.data?.items.find(
      (contact) => contact.id === targetContactId
    )
    try {
      const saved = item
        ? await update.mutateAsync({
            id: item.id,
            title: title.trim(),
            body,
            ...(changedTime ? { dueAt } : {}),
            ...(changedRepeat ? { recurrence } : {}),
            ...(changedRepeat || changedUntil ? { recurrenceUntil } : {}),
            ...(leadMinutes !== (item.leadMinutes ?? null)
              ? { leadMinutes }
              : {}),
            targetContactId,
            targetLabel: selectedContact?.title ?? null,
          })
        : await create.mutateAsync({
            kind: "reminder",
            title: title.trim(),
            body,
            dueAt,
            recurrence,
            recurrenceUntil,
            leadMinutes,
            targetContactId,
            targetLabel: selectedContact?.title ?? null,
          })
      // The rule decides the real start date, so show where it landed rather
      // than leaving the form's date as the last thing the user saw.
      if (saved.dueAt && saved.dueAt !== dueAt)
        toast.info(`Jadwal pertama: ${displayTime(saved.dueAt, zone)}.`)
      onClose()
    } catch {
      /* Mutation hook presents the API error; keep the draft open. */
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
            {item ? "Edit pengingat" : "Pengingat baru"}
          </DialogTitle>
          <DialogDescription>
            Simpan waktunya, lanjutkan harimu.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-6">
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="reminder-title">
                Ingatkan tentang apa?
              </FieldLabel>
              <Input
                id="reminder-title"
                autoFocus
                required
                maxLength={500}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Misalnya, bayar tagihan internet"
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="reminder-contact">
                Orang terkait (opsional)
              </FieldLabel>
              <Select
                value={targetContactId ?? "none"}
                onValueChange={(value) =>
                  setTargetContactId(value === "none" ? null : String(value))
                }
              >
                <SelectTrigger id="reminder-contact" className="min-h-12 w-full">
                  <SelectValue placeholder="Pilih kontak" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Tanpa kontak</SelectItem>
                  {[...(contacts.data?.items ?? [])]
                    .sort((a, b) => a.title.localeCompare(b.title, "id-ID"))
                    .map((contact) => (
                      <SelectItem key={contact.id} value={contact.id}>
                        {contact.title}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
              <FieldDescription>
                Membantu Satsy mengenali siapa yang dimaksud saat mengingatkan.
              </FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor="reminder-time">Tanggal dan jam</FieldLabel>
              <Input
                id="reminder-time"
                type="datetime-local"
                required
                value={due}
                onChange={(e) => setDue(e.target.value)}
              />
              <FieldDescription>
                Zona waktu: {zone}.
                {item?.status === "snoozed"
                  ? " Mengubah jam akan menggantikan waktu tunda sebelumnya."
                  : ""}
              </FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor="reminder-lead">
                Ingatkan lebih awal
              </FieldLabel>
              <ToggleGroup
                id="reminder-lead"
                variant="outline"
                className="flex-wrap"
                value={[String(lead)]}
                onValueChange={(value) =>
                  value[0] !== undefined && setLead(Number(value[0]))
                }
              >
                {LEAD_OPTIONS.map((option) => (
                  <ToggleGroupItem
                    key={option.value}
                    value={String(option.value)}
                    className="min-h-10"
                  >
                    {option.label}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
              <FieldDescription>
                {lead > 0
                  ? "Kamu dapat dua pesan: satu ancang-ancang, satu tepat di jamnya."
                  : "Satu pesan, tepat di jam yang kamu pilih."}
              </FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor="reminder-repeat">Pengulangan</FieldLabel>
              {repeat.freq === "custom" ? (
                <FieldDescription>
                  Pengingat ini pakai aturan khusus dari chat (
                  {describeRecurrence(repeat.rule)}) dan tetap dipakai.{" "}
                  <button
                    type="button"
                    className="underline underline-offset-2"
                    onClick={() => setRepeat({ freq: "none" })}
                  >
                    Ganti jadi sekali saja
                  </button>
                  .
                </FieldDescription>
              ) : (
                <>
                  <ToggleGroup
                    id="reminder-repeat"
                    variant="outline"
                    className="flex-wrap"
                    value={[repeat.freq]}
                    onValueChange={(value) =>
                      value[0] && pickFrequency(value[0])
                    }
                  >
                    {frequencies.map((option) => (
                      <ToggleGroupItem
                        key={option.value}
                        value={option.value}
                        className="min-h-10"
                      >
                        {option.label}
                      </ToggleGroupItem>
                    ))}
                  </ToggleGroup>
                  {repeat.freq === "weekly" && (
                    <ToggleGroup
                      multiple
                      variant="outline"
                      aria-label="Hari pengulangan"
                      className="mt-2 flex-wrap"
                      value={repeat.days}
                      onValueChange={(days) =>
                        setRepeat({
                          freq: "weekly",
                          days: days.length
                            ? (days as typeof repeat.days)
                            : [defaults.weekday],
                        })
                      }
                    >
                      {weekdayOptions.map((day) => (
                        <ToggleGroupItem
                          key={day.value}
                          value={day.value}
                          aria-label={WEEKDAY_LABELS[day.value]}
                          className="min-h-10 min-w-11"
                        >
                          {day.label}
                        </ToggleGroupItem>
                      ))}
                    </ToggleGroup>
                  )}
                  {repeat.freq === "monthly" && (
                    <FieldDescription>
                      Diulang setiap tanggal {defaults.monthday}. Bulan yang
                      tidak punya tanggal itu dilewati.
                    </FieldDescription>
                  )}
                  {shiftsStart && (
                    <FieldDescription>
                      Tanggal mulainya digeser ke hari pertama yang cocok.
                    </FieldDescription>
                  )}
                </>
              )}
            </Field>
            {repeat.freq !== "none" && (
              <Field>
                <FieldLabel htmlFor="reminder-until">
                  Berhenti setelah (opsional)
                </FieldLabel>
                <Input
                  id="reminder-until"
                  type="date"
                  value={until}
                  min={due.slice(0, 10)}
                  onChange={(e) => setUntil(e.target.value)}
                />
                <FieldDescription>
                  Kosongkan kalau mau jalan terus.
                </FieldDescription>
              </Field>
            )}
            <Field>
              <FieldLabel htmlFor="reminder-body">
                Detail tambahan (opsional)
              </FieldLabel>
              <Textarea
                id="reminder-body"
                maxLength={20000}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Nomor tagihan, tautan, atau hal yang perlu disiapkan"
              />
            </Field>
          </FieldGroup>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={onClose}
              className="min-h-11"
            >
              Batal
            </Button>
            <Button
              type="submit"
              disabled={busy || !title.trim()}
              className="min-h-11"
            >
              {busy && <Spinner />}Simpan pengingat
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
