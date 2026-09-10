import type { Item } from "@/lib/api/types"
import { inputToUtc, localInput } from "@/lib/agenda"
import { addDays } from "@/lib/event-schedule"

/** The four react-big-calendar views this dashboard offers. */
export type CalendarView = "month" | "week" | "day" | "agenda"

/** How many days ahead the agenda view reaches from its anchor. */
const AGENDA_SPAN = 30

/**
 * Every day is a `YYYY-MM-DD` key and every calculation on one runs in UTC,
 * which is what keeps a grid built at 23:00 in Jakarta from sliding a day.
 * The account timezone enters only twice: when an instant is turned into a
 * day key, and when a day key is turned back into an instant for the API.
 */

export function dayKey(date: Date, zone: string) {
  return localInput(date, zone).slice(0, 10)
}

/** Monday, because that is where an Indonesian week starts. */
function startOfWeek(day: string) {
  const weekday = (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7
  return addDays(day, -weekday)
}

function weekDays(day: string) {
  const monday = startOfWeek(day)
  return Array.from({ length: 7 }, (_, index) => addDays(monday, index))
}

export function moveMonth(month: string, amount: number) {
  const [year, value] = month.split("-").map(Number)
  const date = new Date(Date.UTC(year, value - 1 + amount, 1))
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`
}

/**
 * The days a month grid draws: whole weeks, Monday first, trailing into the
 * neighbouring months. Five weeks or six, never a blank row padded to 42.
 */
export function calendarDays(month: string) {
  const [year, value] = month.split("-").map(Number)
  const first = new Date(Date.UTC(year, value - 1, 1))
  const leading = (first.getUTCDay() + 6) % 7
  const length = new Date(Date.UTC(year, value, 0)).getUTCDate()
  const cells = Math.ceil((leading + length) / 7) * 7

  return Array.from({ length: cells }, (_, index) => {
    const date = new Date(Date.UTC(year, value - 1, index - leading + 1))
    return {
      key: date.toISOString().slice(0, 10),
      day: date.getUTCDate(),
      current: date.getUTCMonth() === value - 1,
    }
  })
}

/** The days one view covers, in the order it draws them. */
function viewDays(view: CalendarView, anchor: string): string[] {
  if (view === "month") return calendarDays(anchor.slice(0, 7)).map((d) => d.key)
  if (view === "week") return weekDays(anchor)
  if (view === "day") return [anchor]
  return Array.from({ length: AGENDA_SPAN }, (_, index) =>
    addDays(anchor, index)
  )
}

/**
 * The query window for a view. `overlaps` asks the API for everything running
 * through the window rather than only what starts inside it, so a trip booked
 * last week still shows on today's column.
 */
export function viewBounds(view: CalendarView, anchor: string, zone: string) {
  const days = viewDays(view, anchor)
  return {
    dueAfter: dayStart(days[0], zone),
    dueBefore: dayStart(addDays(days[days.length - 1], 1), zone),
    overlaps: true,
  }
}

/**
 * The instant a day begins in the account's timezone.
 *
 * A handful of zones move their clocks at midnight, and on that one night
 * 00:00 does not exist. An hour later always does, and a window that opens an
 * hour late once a year is a far better answer than a calendar that throws.
 */
function dayStart(day: string, zone: string): string {
  try {
    return inputToUtc(`${day}T00:00`, zone)
  } catch {
    return inputToUtc(`${day}T01:00`, zone)
  }
}

export function moveAnchor(
  view: CalendarView,
  anchor: string,
  amount: number
): string {
  if (view === "month") {
    const month = moveMonth(anchor.slice(0, 7), amount)
    // Keep the day of the month where it can exist: 31 January stepped
    // forward has to land in February somewhere, and the 1st is the honest
    // answer for a grid that is about to redraw anyway.
    return `${month}-01`
  }
  if (view === "week") return addDays(anchor, amount * 7)
  if (view === "day") return addDays(anchor, amount)
  return addDays(anchor, amount * AGENDA_SPAN)
}

/**
 * First and last day an event touches, inclusive.
 *
 * An end at exactly midnight belongs to the evening before — that is how an
 * all-day event is stored (00:00 to the next 00:00) and how anyone reading
 * "sampai tanggal 3" means it.
 */
export function eventSpan(item: Item, zone: string) {
  if (!item.dueAt) return null
  const from = dayKey(new Date(item.dueAt), zone)
  if (!item.endsAt) return { from, to: from }

  const end = localInput(new Date(item.endsAt), zone)
  const to = end.endsWith("T00:00") ? addDays(end.slice(0, 10), -1) : end.slice(0, 10)
  return { from, to: to < from ? from : to }
}

/**
 * Events keyed by every day they cover, each list in clock order with all-day
 * entries first. A three-day trip appears under all three keys, which is what
 * lets the agenda panel show it on each of them.
 */
export function eventsByDay(items: Item[], zone: string) {
  const grouped = new Map<string, Item[]>()

  for (const item of items) {
    const span = eventSpan(item, zone)
    if (!span) continue
    for (let day = span.from; day <= span.to; day = addDays(day, 1)) {
      grouped.set(day, [...(grouped.get(day) ?? []), item])
    }
  }

  for (const [day, list] of grouped) {
    grouped.set(day, [...list].sort(compareForDay(day, zone)))
  }

  return grouped
}

function compareForDay(day: string, zone: string) {
  return (a: Item, b: Item) => {
    const spanning = (item: Item) =>
      item.allDay || (eventSpan(item, zone)?.from ?? day) < day
    if (spanning(a) !== spanning(b)) return spanning(a) ? -1 : 1
    return (a.dueAt ?? "").localeCompare(b.dueAt ?? "")
  }
}

export function monthLabel(month: string, locale = "id-ID") {
  return new Intl.DateTimeFormat(locale, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${month}-01T00:00:00Z`))
}

export function dayLabel(day: string, locale = "id-ID") {
  return new Intl.DateTimeFormat(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${day}T00:00:00Z`))
}

/** "1 – 7 September 2026", collapsing whatever the two ends share. */
export function weekLabel(day: string, locale = "id-ID") {
  const days = weekDays(day)
  const from = new Date(`${days[0]}T00:00:00Z`)
  const to = new Date(`${days[6]}T00:00:00Z`)
  const part = (date: Date, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" }).format(date)

  if (days[0].slice(0, 7) === days[6].slice(0, 7)) {
    return `${part(from, { day: "numeric" })} – ${part(to, { day: "numeric", month: "long", year: "numeric" })}`
  }
  if (days[0].slice(0, 4) === days[6].slice(0, 4)) {
    return `${part(from, { day: "numeric", month: "short" })} – ${part(to, { day: "numeric", month: "short", year: "numeric" })}`
  }
  const full: Intl.DateTimeFormatOptions = {
    day: "numeric",
    month: "short",
    year: "numeric",
  }
  return `${part(from, full)} – ${part(to, full)}`
}

