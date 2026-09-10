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
  placeholder,
  clearable = false,
  className,
  "aria-label": ariaLabel,
}: {
  id?: string
  value: string
  onChange: (day: string) => void
  /** Earliest selectable day, as `YYYY-MM-DD`. */
  min?: string
  placeholder?: string
  clearable?: boolean
  className?: string
  "aria-label"?: string
}) {
  const { locale, t } = useI18n()
  const [open, setOpen] = React.useState(false)
  const format = React.useMemo(
    () =>
      new Intl.DateTimeFormat(locale, {
        weekday: "short",
        day: "numeric",
        month: "long",
        year: "numeric",
      }),
    [locale]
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
              variant="outline"
              className={cn(
                "min-h-11 w-full min-w-0 flex-1 justify-between font-normal",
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
          <CalendarIcon data-icon="inline-end" />
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto p-0">
          <Calendar
            /* 28px cells miss the 44px touch target the design rules ask for,
               and a date is a thing people tap on a phone. */
            className="[--cell-size:--spacing(11)]"
            mode="single"
            required
            autoFocus
            captionLayout="dropdown"
            locale={locale === "en-US" ? enUS : indonesian}
            startMonth={new Date(thisYear - 1, 0)}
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
          variant="ghost"
          size="icon"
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
