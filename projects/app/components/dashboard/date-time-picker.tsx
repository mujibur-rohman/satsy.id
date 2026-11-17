"use client"
import { TimePicker as MantineTimePicker } from "@mantine/dates"
import { cn } from "@/lib/utils"
import { DatePicker } from "./date-picker"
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
  return (
    <MantineTimePicker
      id={id}
      value={time}
      onChange={onChange}
      className={className}
      format="24h"
      withDropdown
      aria-label="Jam / Time"
    />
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
