"use client"

import { useMemo, useState } from "react"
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
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox"
import { DatePicker } from "./date-picker"
import { DateTimePicker } from "./date-time-picker"
import { useI18n } from "@/components/locale-provider"

/**
 * The four shapes worth a button. A rule the agent wrote that none of them can
 * express — "tiap dua minggu", "Selasa kedua tiap bulan" — keeps its own
 * option so that opening the reminder to fix a typo cannot quietly downgrade
 * its schedule.
 */
const frequencies = [
  { value: "none", label: ["Sekali", "Once"] },
  { value: "daily", label: ["Tiap hari", "Daily"] },
  { value: "weekly", label: ["Tiap minggu", "Weekly"] },
  { value: "monthly", label: ["Tiap bulan", "Monthly"] },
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
  const { locale, t } = useI18n()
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
  const contactOptions = useMemo(
    () =>
      [...(contacts.data?.items ?? [])]
        .sort((a, b) => a.title.localeCompare(b.title, locale))
        .map((contact) => ({ value: contact.id, label: contact.title })),
    [contacts.data?.items, locale]
  )
  /**
   * The whole option, not its id: Base UI reads `label` off the selected value
   * to fill the input, so handing it a bare string shows the contact id.
   */
  const selectedContact =
    contactOptions.find((option) => option.value === targetContactId) ?? null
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
        error instanceof Error
          ? error.message
          : t("Periksa tanggal dan jam.", "Check the date and time.")
      )
      return
    }
    const changedTime =
      !existingTime || localInput(new Date(existingTime), zone) !== due
    if (changedTime && Date.parse(dueAt) <= Date.now()) {
      toast.error(
        t(
          "Pilih waktu pengingat yang belum lewat.",
          "Choose a reminder time in the future."
        )
      )
      return
    }
    if (recurrenceUntil && Date.parse(recurrenceUntil) < Date.parse(dueAt)) {
      toast.error(
        t(
          "Tanggal berakhirnya lebih awal dari jadwal pertama.",
          "The end date is earlier than the first occurrence."
        )
      )
      return
    }
    const leadMinutes = lead > 0 ? lead : null
    const recurrence = buildRecurrence(repeat)
    const changedRepeat = recurrence !== (item?.recurrence ?? null)
    const changedUntil =
      recurrenceUntil !== (item?.recurrenceUntil ?? null) &&
      !(recurrenceUntil === null && !item?.recurrenceUntil)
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
            targetLabel: selectedContact?.label ?? null,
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
            targetLabel: selectedContact?.label ?? null,
          })
      // The rule decides the real start date, so show where it landed rather
      // than leaving the form's date as the last thing the user saw.
      if (saved.dueAt && saved.dueAt !== dueAt)
        toast.info(
          t(
            `Jadwal pertama: ${displayTime(saved.dueAt, zone)}.`,
            `First occurrence: ${displayTime(saved.dueAt, zone, locale)}.`
          )
        )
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
            {item
              ? t("Edit pengingat", "Edit reminder")
              : t("Pengingat baru", "New reminder")}
          </DialogTitle>
          <DialogDescription>
            {t(
              "Simpan waktunya, lanjutkan harimu.",
              "Save the time and get on with your day."
            )}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-6">
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="reminder-title">
                {t("Ingatkan tentang apa?", "What should I remind you about?")}
              </FieldLabel>
              <Input
                id="reminder-title"
                autoFocus
                required
                maxLength={500}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t(
                  "Misalnya, bayar tagihan internet",
                  "For example, pay the internet bill"
                )}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="reminder-contact">
                {t("Orang terkait (opsional)", "Related person (optional)")}
              </FieldLabel>
              <Combobox
                items={contactOptions}
                value={selectedContact}
                onValueChange={(option) =>
                  setTargetContactId(option?.value ?? null)
                }
                isItemEqualToValue={(option, current) =>
                  option.value === current.value
                }
              >
                <ComboboxInput
                  id="reminder-contact"
                  className="min-h-11 w-full"
                  showClear
                  placeholder={t("Cari nama kontak", "Search for a contact")}
                />
                <ComboboxContent>
                  <ComboboxEmpty>
                    {t("Kontak tidak ditemukan.", "No contact found.")}
                  </ComboboxEmpty>
                  <ComboboxList>
                    {(contact: { value: string; label: string }) => (
                      <ComboboxItem
                        key={contact.value}
                        value={contact}
                        className="min-h-11"
                      >
                        {contact.label}
                      </ComboboxItem>
                    )}
                  </ComboboxList>
                </ComboboxContent>
              </Combobox>
              <FieldDescription>
                {t(
                  "Membantu Satsy mengenali siapa yang dimaksud saat mengingatkan.",
                  "Helps Satsy know who you mean when reminding you."
                )}
              </FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor="reminder-time">
                {t("Tanggal dan jam", "Date and time")}
              </FieldLabel>
              <DateTimePicker
                id="reminder-time"
                value={due}
                onChange={setDue}
              />
              <FieldDescription>
                {t("Zona waktu", "Timezone")}: {zone}.
                {item?.status === "snoozed"
                  ? t(
                      " Mengubah jam akan menggantikan waktu tunda sebelumnya.",
                      " Changing the time replaces the previous snooze."
                    )
                  : ""}
              </FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor="reminder-lead">
                {t("Ingatkan lebih awal", "Remind me early")}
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
                    {locale === "en-US"
                      ? (
                          {
                            0: "On time",
                            10: "10 minutes",
                            15: "15 minutes",
                            30: "30 minutes",
                            60: "1 hour",
                            1440: "1 day",
                          } as Record<number, string>
                        )[option.value]
                      : option.label}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
              <FieldDescription>
                {lead > 0
                  ? t(
                      "Kamu dapat dua pesan: satu buat reminder, satunya lagi di sesuai jamnya.",
                      "You’ll get two messages: one heads-up and one on time."
                    )
                  : t(
                      "Satu pesan, tepat di jam yang kamu pilih.",
                      "One message at the time you chose."
                    )}
              </FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor="reminder-repeat">
                {t("Pengulangan", "Repeat")}
              </FieldLabel>
              {repeat.freq === "custom" ? (
                <FieldDescription>
                  {t(
                    `Pengingat ini pakai aturan khusus dari chat (${describeRecurrence(repeat.rule)}) dan tetap dipakai. `,
                    `This reminder uses a custom rule from chat (${describeRecurrence(repeat.rule, locale)}) and will keep using it. `
                  )}
                  <button
                    type="button"
                    className="underline underline-offset-2"
                    onClick={() => setRepeat({ freq: "none" })}
                  >
                    {t("Ganti jadi sekali saja", "Change to one time")}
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
                        {t(option.label[0], option.label[1])}
                      </ToggleGroupItem>
                    ))}
                  </ToggleGroup>
                  {repeat.freq === "weekly" && (
                    <ToggleGroup
                      multiple
                      variant="outline"
                      aria-label={t("Hari pengulangan", "Repeat days")}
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
                      {t(
                        `Diulang setiap tanggal ${defaults.monthday}. Bulan yang tidak punya tanggal itu dilewati.`,
                        `Repeats on day ${defaults.monthday}. Months without that date are skipped.`
                      )}
                    </FieldDescription>
                  )}
                  {shiftsStart && (
                    <FieldDescription>
                      {t(
                        "Tanggal mulainya digeser ke hari pertama yang cocok.",
                        "The start date moves to the first matching day."
                      )}
                    </FieldDescription>
                  )}
                </>
              )}
            </Field>
            {repeat.freq !== "none" && (
              <Field>
                <FieldLabel htmlFor="reminder-until">
                  {t("Berhenti setelah (opsional)", "Stop after (optional)")}
                </FieldLabel>
                <DatePicker
                  id="reminder-until"
                  value={until}
                  min={due.slice(0, 10)}
                  onChange={setUntil}
                  placeholder={t("Tanpa batas akhir", "No end date")}
                  clearable
                />
                <FieldDescription>
                  {t(
                    "Kosongkan kalau mau jalan terus.",
                    "Leave empty to keep it running."
                  )}
                </FieldDescription>
              </Field>
            )}
            <Field>
              <FieldLabel htmlFor="reminder-body">
                {t(
                  "Detail tambahan (opsional)",
                  "Additional details (optional)"
                )}
              </FieldLabel>
              <Textarea
                id="reminder-body"
                maxLength={20000}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder={t(
                  "Nomor tagihan, tautan, atau hal yang perlu disiapkan",
                  "Account number, link, or anything to prepare"
                )}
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
              {t("Batal", "Cancel")}
            </Button>
            <Button
              type="submit"
              disabled={busy || !title.trim()}
              className="min-h-11"
            >
              {busy && <Spinner />}
              {t("Simpan pengingat", "Save reminder")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
