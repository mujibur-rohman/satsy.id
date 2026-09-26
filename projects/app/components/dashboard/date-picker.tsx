"use client"

import * as React from "react"
import { CalendarIcon, XIcon } from "lucide-react"
import { enUS, id as indonesian } from "react-day-picker/locale"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { useI18n } from "@/components/locale-provider"

const pad = (value: number) => String(value).padStart(2, "0")

/**
 * `YYYY-MM-DD` and `Date` are read through the browser's own calendar fields,
 * never through UTC. The account timezone is already baked into the string by
 * `localInput`, so converting a second time here would move the day.
 */
export function dayToDate(day: string): Date | undefined {
  const [year, month, date] = day.split("-").map(Number)
  return year && month && date ? new Date(year, month - 1, date) : undefined
}

export function dateToDay(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** A date-only value — `YYYY-MM-DD` — where an empty string means "unset". */
export function DatePicker({
  id,
  value,
  onChange,
  min,
  startYear,
  placeholder,
  clearable = false,
  compact = false,
  className,
  "aria-label": ariaLabel,
}: {
  id?: string
  value: string
  onChange: (day: string) => void
  /** Earliest selectable day, as `YYYY-MM-DD`. */
  min?: string
  /** First year available in the month/year dropdown. */
  startYear?: number
  placeholder?: string
  clearable?: boolean
  /** Use a short date label in dense toolbars. */
  compact?: boolean
  className?: string
  "aria-label"?: string
}) {
  const { locale, t } = useI18n()
  const [open, setOpen] = React.useState(false)
  const format = React.useMemo(
    () =>
      new Intl.DateTimeFormat(locale, {
        weekday: compact ? undefined : "short",
        day: "numeric",
        month: compact ? "short" : "long",
        year: "numeric",
      }),
    [locale, compact]
  )
  const selected = dayToDate(value)
  const before = min ? dayToDate(min) : undefined
  // The month and year dropdowns need bounds, and an agenda only ever reaches a
  // little way back and a few years forward.
  const thisYear = new Date().getFullYear()

  return (
    <div className={cn("flex min-w-0 flex-1 items-center gap-1", className)}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={
            <Button
              type="button"
              id={id}
              aria-label={ariaLabel}
              variant="outlined"
              color="default-gray"
              className={cn(
                "min-h-11 w-full min-w-0 flex-1 justify-between border-input bg-transparent font-normal text-foreground shadow-none hover:border-ring hover:bg-transparent focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
                !selected && "text-muted-foreground"
              )}
            />
          }
        >
          <span className="truncate">
            {selected
              ? format.format(selected)
              : (placeholder ?? t("Pilih tanggal", "Pick a date"))}
          </span>
          <CalendarIcon
            data-icon="inline-end"
            className="text-muted-foreground"
          />
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto p-0">
          <Calendar
            /* Keep the calendar inside a 320px viewport while using larger
               targets when the phone has enough horizontal room. */
            className="[--cell-size:--spacing(10)] min-[360px]:[--cell-size:--spacing(11)]"
            key={value || min || "empty"}
            mode="single"
            required
            autoFocus
            captionLayout="dropdown"
            locale={locale === "en-US" ? enUS : indonesian}
            startMonth={new Date(startYear ?? thisYear - 1, 0)}
            endMonth={new Date(thisYear + 5, 11)}
            selected={selected}
            defaultMonth={selected ?? before}
            disabled={before ? { before } : undefined}
            onSelect={(date: Date) => {
              onChange(dateToDay(date))
              setOpen(false)
            }}
          />
        </PopoverContent>
      </Popover>
      {clearable && value && (
        <Button
          type="button"
          variant="text"
          iconOnly
          className="size-11 shrink-0"
          aria-label={t("Kosongkan tanggal", "Clear the date")}
          onClick={() => onChange("")}
        >
          <XIcon />
        </Button>
      )}
    </div>
  )
}
