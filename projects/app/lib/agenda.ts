import type { Item } from "@/lib/api/types"

export function localInput(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date)
  const part = (name: string) => parts.find((p) => p.type === name)?.value
  return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`
}

/** Interpret the form in the account timezone, even on a device abroad. */
export function inputToUtc(value: string, timeZone: string): string {
  const target = Date.parse(`${value}:00Z`)
  let timestamp = target
  for (let i = 0; i < 3; i++) {
    const displayed = Date.parse(
      `${localInput(new Date(timestamp), timeZone)}:00Z`
    )
    timestamp += target - displayed
  }
  if (localInput(new Date(timestamp), timeZone) !== value) {
    throw new Error(
      "Jam ini tidak tersedia di zona waktu kamu. Pilih jam lain."
    )
  }
  return new Date(timestamp).toISOString()
}

export const scheduledAt = (item: Item) =>
  item.status === "snoozed" ? (item.snoozedUntil ?? item.dueAt) : item.dueAt

export function agendaGroup(item: Item, now: Date, zone: string) {
  const time = scheduledAt(item)
  if (!time) return "unscheduled"
  const day = localInput(new Date(time), zone).slice(0, 10)
  const today = localInput(now, zone).slice(0, 10)
  return day < today ? "overdue" : day === today ? "today" : "upcoming"
}

export function displayTime(value: string, zone: string, locale = "id-ID") {
  return new Intl.DateTimeFormat(locale, {
    timeZone: zone,
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value))
}

/** RRULE BYDAY codes, in the order an Indonesian week is read. */
const WEEKDAYS = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"] as const

export type Weekday = (typeof WEEKDAYS)[number]

/**
 * The shapes of repetition a person actually asks for, which is not the whole
 * of RFC 5545. Anything richer than these — an interval, a count, "the second
 * Tuesday" — arrives from the agent as `custom` and is carried through
 * untouched rather than flattened into the nearest option the form has.
 */
export type Repeat =
  | { freq: "none" }
  | { freq: "daily" }
  | { freq: "yearly" }
  /** Empty `days` repeats on whatever weekday the due date falls on. */
  | { freq: "weekly"; days: Weekday[] }
  /** A `day` of null repeats on whatever date the due date falls on. */
  | { freq: "monthly"; day: number | null }
  | { freq: "custom"; rule: string }

export const WEEKDAY_LABELS: Record<Weekday, string> = {
  MO: "Senin",
  TU: "Selasa",
  WE: "Rabu",
  TH: "Kamis",
  FR: "Jumat",
  SA: "Sabtu",
  SU: "Minggu",
}

export const weekdayOptions = WEEKDAYS.map((value) => ({
  value,
  label: WEEKDAY_LABELS[value].slice(0, 3),
}))

export function buildRecurrence(repeat: Repeat): string | null {
  switch (repeat.freq) {
    case "none":
      return null
    case "daily":
      return "FREQ=DAILY"
    case "yearly":
      return "FREQ=YEARLY"
    case "weekly":
      return repeat.days.length
        ? `FREQ=WEEKLY;BYDAY=${repeat.days.join(",")}`
        : "FREQ=WEEKLY"
    case "monthly":
      return repeat.day
        ? `FREQ=MONTHLY;BYMONTHDAY=${repeat.day}`
        : "FREQ=MONTHLY"
    case "custom":
      return repeat.rule
  }
}

export function parseRecurrence(rule: string | null): Repeat {
  if (!rule) return { freq: "none" }
  const custom: Repeat = { freq: "custom", rule }
  const parts = new Map(
    rule
      .replace(/^RRULE:/i, "")
      .split(";")
      .map((part) => {
        const [key, value = ""] = part.split("=")
        return [key.trim().toUpperCase(), value.trim().toUpperCase()] as const
      })
  )
  const understood = ["FREQ", "BYDAY", "BYMONTHDAY", "WKST"]
  if ([...parts.keys()].some((key) => !understood.includes(key))) return custom

  switch (parts.get("FREQ")) {
    case "DAILY":
      return parts.has("BYDAY") || parts.has("BYMONTHDAY")
        ? custom
        : { freq: "daily" }
    case "YEARLY":
      return parts.has("BYDAY") || parts.has("BYMONTHDAY")
        ? custom
        : { freq: "yearly" }
    case "WEEKLY": {
      const days = parts.get("BYDAY")?.split(",").filter(Boolean) ?? []
      const known = (day: string): day is Weekday =>
        (WEEKDAYS as readonly string[]).includes(day)
      return parts.has("BYMONTHDAY") || !days.every(known)
        ? custom
        : { freq: "weekly", days }
    }
    case "MONTHLY": {
      const raw = parts.get("BYMONTHDAY")
      const day = raw ? Number(raw) : null
      const usable =
        day === null || (Number.isInteger(day) && day >= 1 && day <= 31)
      return parts.has("BYDAY") || !usable ? custom : { freq: "monthly", day }
    }
    default:
      return custom
  }
}

/** How the repetition reads in a list, in the words the user would use. */
export function describeRecurrence(
  rule: string | null,
  locale = "id-ID"
): string | null {
  const en = locale === "en-US"
  const repeat = parseRecurrence(rule)
  switch (repeat.freq) {
    case "none":
      return null
    case "daily":
      return en ? "Every day" : "Setiap hari"
    case "yearly":
      return en ? "Every year" : "Setiap tahun"
    case "weekly":
      return repeat.days.length
        ? `${en ? "Every" : "Setiap"} ${repeat.days.map((day) => (en ? ({ MO: "Monday", TU: "Tuesday", WE: "Wednesday", TH: "Thursday", FR: "Friday", SA: "Saturday", SU: "Sunday" } as Record<Weekday, string>)[day] : WEEKDAY_LABELS[day])).join(", ")}`
        : en
          ? "Every week"
          : "Setiap minggu"
    case "monthly":
      return repeat.day
        ? en
          ? `Every month on day ${repeat.day}`
          : `Setiap tanggal ${repeat.day}`
        : en
          ? "Every month"
          : "Setiap bulan"
    case "custom": {
      // A detailed RRULE stays custom in the editor, but its frequency can
      // still be shown in the list (for example a birthday with BYMONTH).
      const fields = new Map(
        repeat.rule
          .replace(/^RRULE:/i, "")
          .split(";")
          .map((part) => {
            const [key, value] = part.split("=")
            return [key.trim().toUpperCase(), value?.trim().toUpperCase()]
          })
      )
      const units: Record<string, [string, string]> = {
        DAILY: ["hari", "day"],
        WEEKLY: ["minggu", "week"],
        MONTHLY: ["bulan", "month"],
        YEARLY: ["tahun", "year"],
      }
      const unit = units[fields.get("FREQ") ?? ""]
      if (!unit) return en ? "Custom schedule" : "Jadwal khusus"

      const interval = Number(fields.get("INTERVAL") ?? 1)
      if (!Number.isInteger(interval) || interval < 1) {
        return en ? "Custom schedule" : "Jadwal khusus"
      }
      if (interval === 1) {
        return en ? `Every ${unit[1]}` : `Setiap ${unit[0]}`
      }
      return en
        ? `Every ${interval} ${unit[1]}s`
        : `Setiap ${interval} ${unit[0]}`
    }
  }
}

/** The BYDAY code and day of the month of a `datetime-local` value. */
export function repeatDefaults(input: string): {
  weekday: Weekday
  monthday: number
} {
  const date = new Date(`${input}:00Z`)
  return {
    weekday: WEEKDAYS[(date.getUTCDay() + 6) % 7],
    monthday: date.getUTCDate(),
  }
}

/** Ancang-ancang, dibaca seperti orang menyebutnya. */
export const LEAD_OPTIONS = [
  { value: 0, label: "Tepat waktu" },
  { value: 10, label: "10 menit" },
  { value: 15, label: "15 menit" },
  { value: 30, label: "30 menit" },
  { value: 60, label: "1 jam" },
  { value: 1440, label: "1 hari" },
] as const

export function describeLead(
  minutes: number | null,
  locale = "id-ID"
): string | null {
  if (!minutes) return null
  if (locale === "en-US") {
    if (minutes % 1440 === 0)
      return `${minutes / 1440} day${minutes === 1440 ? "" : "s"} before`
    if (minutes % 60 === 0)
      return `${minutes / 60} hour${minutes === 60 ? "" : "s"} before`
    return `${minutes} minutes before`
  }
  const option = LEAD_OPTIONS.find((entry) => entry.value === minutes)
  if (option) return `${option.label} sebelumnya`
  if (minutes % 1440 === 0) return `${minutes / 1440} hari sebelumnya`
  if (minutes % 60 === 0) return `${minutes / 60} jam sebelumnya`
  return `${minutes} menit sebelumnya`
}
