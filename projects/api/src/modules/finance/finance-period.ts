import { BadRequestException } from '@nestjs/common';

export function localDay(value: Date | string, timezone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(value));
  const get = (type: string) => parts.find((part) => part.type === type)!.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function addDay(day: string, amount = 1): string {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

export function monthRange(day: string) {
  const start = `${day.slice(0, 7)}-01`;
  const next = new Date(`${start}T12:00:00Z`);
  next.setUTCMonth(next.getUTCMonth() + 1);
  return { start, end: addDay(next.toISOString().slice(0, 10), -1) };
}

export function validateRange(from?: string, to?: string) {
  if ((from && !Number.isFinite(Date.parse(from))) || (to && !Number.isFinite(Date.parse(to))) ||
      (from && to && (Date.parse(to) <= Date.parse(from) || Date.parse(to) - Date.parse(from) > 3660 * 86400000))) {
    throw new BadRequestException('Rentang tanggal tidak valid (maksimal 10 tahun).');
  }
}

/** Calendar-month occurrences are derived, not inserted during a GET. */
export function budgetPeriods(budget: { periodStart: string; periodEnd: string; periodTimezone: string; repeatMonthly?: boolean }, from: string, to: string) {
  const first = localDay(from, budget.periodTimezone);
  const last = localDay(new Date(Date.parse(to) - 1), budget.periodTimezone);
  if (!budget.repeatMonthly) return budget.periodStart <= last && budget.periodEnd >= first
    ? [{ start: budget.periodStart, end: budget.periodEnd }] : [];
  const periods: { start: string; end: string }[] = [];
  let cursor = monthRange(first > budget.periodStart ? first : budget.periodStart).start;
  while (cursor <= last) {
    const period = monthRange(cursor);
    periods.push(period);
    cursor = addDay(period.end);
  }
  return periods;
}
