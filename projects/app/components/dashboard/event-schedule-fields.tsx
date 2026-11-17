"use client"

import { useState } from "react"
import { PlusIcon, XIcon } from "lucide-react"

import {
  Button,
  Field,
  FieldDescription,
  FieldLabel,
} from "@/components/mantine/primitives"
import { ToggleGroup, ToggleGroupItem } from "@/components/mantine/overlays"
import { useI18n } from "@/components/locale-provider"
import type { EventSchedule } from "@/lib/event-schedule"
import { DatePicker } from "./date-picker"
import { TimePicker } from "./date-time-picker"

/**
 * When an event happens: one date, two times, and a second date only when the
 * event really needs one.
 *
 * A single calendar in range mode was the obvious way to write this and the
 * wrong one — picking a date after a range already existed extended the range
 * instead of replacing it, so choosing one day became a fight. Two ordinary
 * date fields cannot be misread: the first click picks a date and closes, and
 * a multi-day event is something you ask for on purpose.
 */
export function EventScheduleFields({
  value,
  zone,
  onChange,
}: {
  value: EventSchedule
  zone: string
  onChange: (next: EventSchedule) => void
}) {
  const { t } = useI18n()
  const { fromDay, toDay, startTime, endTime, allDay } = value
  const [showEnd, setShowEnd] = useState(toDay !== fromDay)
  const overnight = !allDay && toDay === fromDay && endTime <= startTime

  /** Moving the start drags a later end along, never behind it. */
  function pickStart(day: string) {
    onChange({ ...value, fromDay: day, toDay: toDay < day ? day : toDay })
  }

  return (
    <>
      <Field>
        <FieldLabel>{t("Durasi acara", "Event duration")}</FieldLabel>
        <ToggleGroup
          variant="outline"
          value={[allDay ? "all-day" : "timed"]}
          onValueChange={(next) =>
            next[0] && onChange({ ...value, allDay: next[0] === "all-day" })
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

      <Field>
        <FieldLabel htmlFor="event-from-day">
          {showEnd ? t("Tanggal mulai", "Start date") : t("Tanggal", "Date")}
        </FieldLabel>
        <DatePicker id="event-from-day" value={fromDay} onChange={pickStart} />
        {!showEnd && (
          <Button
            type="button"
            variant="text"
            className="min-h-11 self-start px-2 text-primary-text"
            onClick={() => setShowEnd(true)}
          >
            <PlusIcon data-icon="inline-start" />
            {t("Acara lebih dari sehari", "Runs for more than a day")}
          </Button>
        )}
      </Field>

      {showEnd && (
        <Field>
          <FieldLabel htmlFor="event-to-day">
            {t("Tanggal selesai", "End date")}
          </FieldLabel>
          <div className="flex items-center gap-1">
            <DatePicker
              id="event-to-day"
              value={toDay}
              min={fromDay}
              onChange={(day) => onChange({ ...value, toDay: day })}
            />
            <Button
              type="button"
              variant="text"
              iconOnly
              className="size-11 shrink-0"
              aria-label={t(
                "Jadikan acara sehari",
                "Make it a single-day event"
              )}
              onClick={() => {
                setShowEnd(false)
                onChange({ ...value, toDay: fromDay })
              }}
            >
              <XIcon />
            </Button>
          </div>
        </Field>
      )}

      {!allDay && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="event-start">
              {t("Mulai", "Starts")}
            </FieldLabel>
            <TimePicker
              id="event-start"
              time={startTime}
              onChange={(time) => onChange({ ...value, startTime: time })}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="event-end">{t("Selesai", "Ends")}</FieldLabel>
            <TimePicker
              id="event-end"
              time={endTime}
              onChange={(time) => onChange({ ...value, endTime: time })}
            />
            {overnight && (
              <FieldDescription>
                {t("Selesai keesokan harinya.", "Ends the following day.")}
              </FieldDescription>
            )}
          </Field>
        </div>
      )}

      <FieldDescription>
        {t("Zona waktu", "Timezone")}: {zone}
      </FieldDescription>
    </>
  )
}
