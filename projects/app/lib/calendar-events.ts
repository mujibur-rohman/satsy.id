import type { Item } from "@/lib/api/types"
import { localInput } from "@/lib/agenda"
import { DEFAULT_LENGTH_MINUTES } from "@/lib/event-schedule"

export interface CalendarEvent {
  id: string
  title: string
  start: Date
  end: Date
  allDay: boolean
  item: Item
}

/**
 * react-big-calendar reads plain `Date` objects in whatever timezone the
 * browser is set to, while everything else here is a UTC instant read in the
 * account's timezone. This module is the seam between them.
 *
 * `toCalendarDate` moves the account's wall clock onto a local Date, so an
 * account in Jakarta sees 09:30 on a laptop set to Berlin. `lib/event-schedule`
 * turns those Dates back into wall clock strings, and `inputToUtc` resolves
 * them at the point of saving. Nothing else needs to think about timezones as
 * long as every crossing goes through these two.
 */
function toCalendarDate(value: string | Date, zone: string): Date {
  const wall = localInput(value instanceof Date ? value : new Date(value), zone)
  // No trailing Z: the browser parses this as its own local time, which is
  // exactly the lie that makes the grid read correctly.
  return new Date(`${wall}:00`)
}

function toCalendarEvent(item: Item, zone: string): CalendarEvent | null {
  if (!item.dueAt) return null

  const start = toCalendarDate(item.dueAt, zone)
  const rawEnd = item.endsAt
    ? toCalendarDate(item.endsAt, zone)
    : new Date(start.getTime() + DEFAULT_LENGTH_MINUTES * 60_000)

  return {
    id: item.id,
    title: item.title,
    start,
    // An all-day event is stored as midnight to the next midnight, which the
    // grid would otherwise spread across two days. Ending it a minute early
    // keeps a one-day event on one day.
    end: item.allDay
      ? new Date(Math.max(start.getTime(), rawEnd.getTime() - 60_000))
      : new Date(Math.max(start.getTime() + 60_000, rawEnd.getTime())),
    allDay: item.allDay,
    item,
  }
}

export function toCalendarEvents(items: Item[], zone: string): CalendarEvent[] {
  return items
    .map((item) => toCalendarEvent(item, zone))
    .filter((event): event is CalendarEvent => event !== null)
}
