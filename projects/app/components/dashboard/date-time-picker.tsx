"use client"

import { cn } from "cn"

import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useI18n } from "@/components/locale-provider"
import { DatePicker } from "./date-picker"

const pad = (value: number) => String(value).padStart(2, "0")

const HOURS = Array.from({ length: 24 }, (_, hour) => pad(hour))
const MINUTES = Array.from({ length: 60 }, (_, minute) => pad(minute))

/**
 * Base UI lines the chosen item up with the trigger by default, the way a
 * native macOS menu does. With 24 or 60 options that lifts the whole list far
 * above the field — over the dialog's own heading — and it stops reading as
 * this field's menu. A plain dropdown below the trigger is what a form wants.
 */
const listProps = {
  alignItemWithTrigger: false,
  align: "start",
  className: "max-h-60 w-18 min-w-0",
} as const

/** An `HH:mm` value, on its own for forms that pick the day somewhere else. */
export function TimePicker({
  id,
  time,
  onChange,
  className,
}: {
  id?: string
  time: string
  onChange: (time: string) => void
  className?: string
}) {
  const { t } = useI18n()
  const [hour = "00", minute = "00"] = time.split(":")

  return (
    <div className={cn("flex shrink-0 items-center gap-1", className)}>
      <Select
        value={hour}
        onValueChange={(next) => onChange(`${String(next)}:${minute}`)}
      >
        <SelectTrigger
          id={id}
          aria-label={t("Jam", "Hour")}
          className="min-h-11 w-18"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent {...listProps}>
          <SelectGroup>
            {HOURS.map((value) => (
              <SelectItem key={value} value={value} className="min-h-11">
                {value}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
      <span className="text-muted-foreground">:</span>
      <Select
        value={minute}
        onValueChange={(next) => onChange(`${hour}:${String(next)}`)}
      >
        <SelectTrigger
          aria-label={t("Menit", "Minute")}
          className="min-h-11 w-18"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent {...listProps}>
          <SelectGroup>
            {MINUTES.map((value) => (
              <SelectItem key={value} value={value} className="min-h-11">
                {value}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </div>
  )
}

/**
 * A `datetime-local` value — `YYYY-MM-DDTHH:mm` — without the native control.
 * An empty string means "unset", which only a `clearable` field can reach.
 */
export function DateTimePicker({
  id,
  value,
  onChange,
  clearable = false,
  startYear,
  placeholder,
  className,
}: {
  id?: string
  value: string
  onChange: (value: string) => void
  clearable?: boolean
  startYear?: number
  placeholder?: string
  className?: string
}) {
  const day = value.slice(0, 10)
  const time = value.slice(11, 16) || "00:00"

  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      <DatePicker
        id={id}
        value={day}
        startYear={startYear}
        onChange={(next) => onChange(next ? `${next}T${time}` : "")}
        clearable={clearable}
        placeholder={placeholder}
        className="min-w-48"
      />
      {/* A time with no date says nothing, and offering one would have to
          invent a day the user never picked. */}
      {day && (
        <TimePicker
          time={time}
          onChange={(next) => onChange(`${day}T${next}`)}
        />
      )}
    </div>
  )
}
