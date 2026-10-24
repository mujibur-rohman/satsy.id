import { DateTime } from "luxon"

const weekdays: Record<string, number> = {
  senin: 1,
  selasa: 2,
  rabu: 3,
  kamis: 4,
  jumat: 5,
  sabtu: 6,
  minggu: 7
}

/** Calendar arithmetic in the user's zone, anchored to acceptance of the turn. */
export function resolveTime(expression: string, timezone: string, now = new Date()): Date {
  let at = DateTime.fromJSDate(now, { zone: timezone })
  if (!at.isValid) throw new Error(`Invalid timezone: ${timezone}`)
  const nearest = /^next (\d{2}):(\d{2})$/.exec(expression)
  if (nearest) {
    let next = at.set({
      hour: Number(nearest[1]),
      minute: Number(nearest[2]),
      second: 0,
      millisecond: 0
    })
    if (next <= at) next = next.plus({ days: 1 })
    return next.toJSDate()
  }
  // Product rule for a bare 1–12 clock today: the earliest of h and h+12
  // still ahead, else tomorrow at h (api clock-hint.ts).
  const bare = /^nearest (\d{2}):(\d{2})$/.exec(expression)
  if (bare) {
    const hour = Number(bare[1]) % 12
    const base = at.set({ minute: Number(bare[2]), second: 0, millisecond: 0 })
    const options = [base.set({ hour: hour === 0 ? 12 : hour }), base.set({ hour: hour === 0 ? 0 : hour + 12 })]
      .filter((t) => t > at)
      .sort((a, b) => a.toMillis() - b.toMillis())
    return (options[0] ?? base.set({ hour: hour === 0 ? 12 : hour }).plus({ days: 1 })).toJSDate()
  }
  const relative = /^now([+-])(\d+)(m|h|d)$/.exec(expression)
  if (relative) {
    const amount = Number(relative[2]) * (relative[1] === "+" ? 1 : -1)
    return at
      .plus({
        [({ m: "minutes", h: "hours", d: "days" } as const)[relative[3] as "m" | "h" | "d"]]: amount
      })
      .toJSDate()
  }
  const match =
    /^(hari ini|besok|lusa|kemarin|akhir bulan|awal bulan depan|akhir desember|(?:senin|selasa|rabu|kamis|jumat|sabtu|minggu)(?: depan| ini)?)(?: (\d{2}):(\d{2}))?$/.exec(
      expression.toLowerCase()
    )
  if (match) {
    const day = match[1]
    if (day === "besok") at = at.plus({ days: 1 })
    else if (day === "lusa") at = at.plus({ days: 2 })
    else if (day === "kemarin") at = at.minus({ days: 1 })
    else if (day === "akhir bulan") at = at.endOf("month")
    else if (day === "awal bulan depan") at = at.plus({ months: 1 }).startOf("month")
    else if (day === "akhir desember") at = at.set({ month: 12 }).endOf("month")
    else if (weekdays[day.split(" ")[0]]) {
      const target = weekdays[day.split(" ")[0]]
      let delta = (target - at.weekday + 7) % 7
      // "sabtu ini" is this week's day, today included; on Sunday the weekend
      // already began yesterday (api local-time.ts currentWeekendRange).
      if (day.endsWith(" ini")) {
        if (at.weekday === 7 && target === 6) delta = -1
      } else if (day.endsWith(" depan")) delta ||= 7
      // A plain weekday that is today means today if its time is still
      // ahead (the product's nearest occurrence), otherwise next week.
      else if (delta === 0 && !(match[2] && at.set({ hour: Number(match[2]), minute: Number(match[3]) }) > at)) delta = 7
      at = at.plus({ days: delta })
    }
    const result = at.set({
      hour: Number(match[2] ?? 0),
      minute: Number(match[3] ?? 0),
      second: 0,
      millisecond: 0
    })
    if (!result.isValid) throw new Error(`Invalid time: ${expression}`)
    return result.toJSDate()
  }
  const iso = DateTime.fromISO(expression, { zone: timezone })
  if (iso.isValid) return iso.toJSDate()
  throw new Error(`Unsupported time expression: ${expression}`)
}

export function timeMatches(
  actual: unknown,
  expected: string,
  timezone: string,
  now: Date
): boolean {
  const value = actual instanceof Date ? actual.getTime() : Date.parse(String(actual))
  const target = resolveTime(expected, timezone, now).getTime()
  return (
    Number.isFinite(value) && Math.abs(value - target) <= (/^now[+-]/.test(expected) ? 120_000 : 0)
  )
}

export function midnightReason(
  value: unknown,
  timezone: string,
  now = new Date()
): string | undefined {
  if (!/besok|lusa|hari ini|\bbsk\b|tomorrow|tmrw/i.test(JSON.stringify(value))) return
  const local = DateTime.fromJSDate(now, { zone: timezone })
  if (local.plus({ days: 1 }).startOf("day").diff(local, "minutes").minutes < 15)
    return `Skipped: less than 15 minutes before midnight in ${timezone}; relative-date assertions could cross a day`
}

export function clock(value: unknown, timezone: string, locale = "id-ID"): string {
  const date = value instanceof Date ? value : new Date(String(value))
  return DateTime.fromJSDate(date, { zone: timezone }).toFormat(
    locale === "en-US" ? "HH:mm" : "HH.mm"
  )
}
