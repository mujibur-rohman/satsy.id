import type { Item } from "@/lib/api/types"
import { inputToUtc, localInput } from "@/lib/agenda"

export const WEEKDAYS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"]

export function monthKey(date: Date, zone: string) {
  return localInput(date, zone).slice(0, 7)
}

export function monthBounds(month: string, zone: string) {
  const [year, value] = month.split("-").map(Number)
  const next =
    value === 12
      ? `${year + 1}-01`
      : `${year}-${String(value + 1).padStart(2, "0")}`
  return {
    dueAfter: inputToUtc(`${month}-01T00:00`, zone),
    dueBefore: inputToUtc(`${next}-01T00:00`, zone),
  }
}

export function moveMonth(month: string, amount: number) {
  const [year, value] = month.split("-").map(Number)
  const date = new Date(Date.UTC(year, value - 1 + amount, 1))
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`
}

export function calendarDays(month: string) {
  const [year, value] = month.split("-").map(Number)
  const first = new Date(Date.UTC(year, value - 1, 1))
  const leading = (first.getUTCDay() + 6) % 7
  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(Date.UTC(year, value - 1, index - leading + 1))
    const key = date.toISOString().slice(0, 10)
    return {
      key,
      day: date.getUTCDate(),
      current: date.getUTCMonth() === value - 1,
    }
  })
}

export function eventDay(item: Item, zone: string) {
  return item.dueAt ? localInput(new Date(item.dueAt), zone).slice(0, 10) : ""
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
