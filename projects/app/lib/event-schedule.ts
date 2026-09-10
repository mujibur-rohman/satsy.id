/**
 * The shape of an event's time, converted between the two ways it is written.
 *
 * Everything here works on wall clock strings — `YYYY-MM-DDTHH:mm` as the
 * account's own clock reads them — and on plain `Date` objects the calendar
 * grid hands over. No timezone conversion happens in this file; that is the
 * caller's last step, and keeping it out is what makes these rules testable.
 *
 * Two conventions meet here and must not be confused:
 *
 * - **Stored:** an all-day event runs from midnight to the midnight *after*
 *   its last day, which is what the API and Google Calendar both use.
 * - **Shown:** a form says "3 to 5 September", both ends inclusive.
 */

export interface EventSchedule {
  /** Inclusive `YYYY-MM-DD` days, and `HH:mm` on the account's clock. */
  fromDay: string
  toDay: string
  startTime: string
  endTime: string
  allDay: boolean
}

export interface StoredRange {
  /** Wall clock `YYYY-MM-DDTHH:mm`, all-day ending at the next midnight. */
  start: string
  end: string
  allDay: boolean
}

/** An event with no end is a moment; give it a body worth drawing. */
export const DEFAULT_LENGTH_MINUTES = 60

export function addDays(day: string, amount: number): string {
  const date = new Date(`${day}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + amount)
  return date.toISOString().slice(0, 10)
}

/** `YYYY-MM-DDTHH:mm` as the browser's own clock reads the date. */
export function wallClock(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0")
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}`
  )
}

export function calendarDay(date: Date): string {
  return wallClock(date).slice(0, 10)
}

/**
 * A dragged interval, said the way the API stores one.
 *
 * The grid hands back two different shapes for the same thing: a month drag
 * ends on the last day it covers, and an all-day block ends a minute before
 * midnight because that is how it was drawn. Both become midnight-to-midnight
 * here, so everything downstream only ever reads one shape.
 */
export function storedRange(
  start: Date,
  end: Date,
  allDay: boolean
): StoredRange {
  if (!allDay) {
    const from = wallClock(start)
    const to = wallClock(end)
    return { start: from, end: to > from ? to : shiftMinutes(start, DEFAULT_LENGTH_MINUTES), allDay }
  }

  const from = calendarDay(start)
  const last = calendarDay(end)
  return {
    start: `${from}T00:00`,
    end: `${addDays(last < from ? from : last, 1)}T00:00`,
    allDay,
  }
}

/** Stored instants, read back as the days and times a form asks for. */
export function scheduleFromStored(range: StoredRange): EventSchedule {
  const fromDay = range.start.slice(0, 10)
  const startTime = range.start.slice(11, 16)
  const endDay = range.end.slice(0, 10)
  const endTime = range.end.slice(11, 16)

  if (range.allDay) {
    const last = endTime === "00:00" ? addDays(endDay, -1) : endDay
    return {
      fromDay,
      toDay: last < fromDay ? fromDay : last,
      startTime: "00:00",
      endTime: "00:00",
      allDay: true,
    }
  }

  // An event that ends the morning after is one evening, not two days, so it
  // is shown on a single date whose end time simply comes first.
  const overnight = endDay === addDays(fromDay, 1) && endTime <= startTime
  return {
    fromDay,
    toDay: overnight || endDay < fromDay ? fromDay : endDay,
    startTime,
    endTime,
    allDay: false,
  }
}

export function storedFromSchedule(schedule: EventSchedule): StoredRange {
  const { fromDay, toDay, startTime, endTime, allDay } = schedule
  const last = toDay < fromDay ? fromDay : toDay

  if (allDay) {
    return {
      start: `${fromDay}T00:00`,
      end: `${addDays(last, 1)}T00:00`,
      allDay: true,
    }
  }

  const endDay =
    last === fromDay && endTime <= startTime ? addDays(fromDay, 1) : last
  return {
    start: `${fromDay}T${startTime}`,
    end: `${endDay}T${endTime}`,
    allDay: false,
  }
}

function shiftMinutes(date: Date, minutes: number): string {
  return wallClock(new Date(date.getTime() + minutes * 60_000))
}
