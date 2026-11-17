"use client"
import { DatePickerInput } from "@mantine/dates"
import { CalendarIcon } from "lucide-react"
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
  return (
    <DatePickerInput
      locale={locale === "en-US" ? "en" : "id"}
      id={id}
      value={value || null}
      onChange={(next) => onChange(next ?? "")}
      clearable={clearable}
      placeholder={placeholder ?? t("Pilih tanggal", "Pick a date")}
      aria-label={ariaLabel}
      valueFormat={compact ? "D MMM YYYY" : "ddd, D MMMM YYYY"}
      leftSection={<CalendarIcon size={17} />}
      className={className}
      minDate={min || (startYear ? `${startYear}-01-01` : undefined)}
      maxDate={`${new Date().getFullYear() + 5}-12-31`}
      dropdownType="popover"
      popoverProps={{ position: "bottom-start" }}
    />
  )
}
