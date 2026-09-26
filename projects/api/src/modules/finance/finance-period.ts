import { BadRequestException } from '@nestjs/common';

export function localDay(value: Date | string, timezone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(value));
  const get = (type: string) => parts.find((part) => part.type === type)!.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function addDay(day: string, amount = 1): string {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

export function dayStart(day: string, timezone: string): string {
  const target = Date.parse(`${day}T00:00:00Z`);
  let time = target;
  for (let i = 0; i < 4; i++) {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(new Date(time));
    const get = (type: string) =>
      parts.find((part) => part.type === type)!.value;
    const local = Date.parse(
      `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}:${get('second')}Z`,
    );
    if (local === target) return new Date(time).toISOString();
    time += target - local;
  }
  throw new BadRequestException('Awal hari tidak tersedia di zona waktu ini.');
}

export function fillTimeline(
  rows: { bucket: string; income: number; expense: number }[],
  from: string,
  to: string,
  timezone: string,
  bucket: 'day' | 'week' | 'month',
) {
  let cursor = localDay(from, timezone);
  if (bucket === 'month') cursor = monthRange(cursor).start;
  if (bucket === 'week')
    cursor = addDay(
      cursor,
      -((new Date(`${cursor}T12:00:00Z`).getUTCDay() + 6) % 7),
    );
  const last = localDay(new Date(Date.parse(to) - 1), timezone);
  const byDate = new Map(rows.map((row) => [row.bucket, row]));
  const result: typeof rows = [];
  while (cursor <= last) {
    result.push(
      byDate.get(cursor) ?? { bucket: cursor, income: 0, expense: 0 },
    );
    cursor =
      bucket === 'month'
        ? addDay(monthRange(cursor).end)
        : addDay(cursor, bucket === 'week' ? 7 : 1);
  }
  return result;
}

export function monthRange(day: string) {
  const start = `${day.slice(0, 7)}-01`;
  const next = new Date(`${start}T12:00:00Z`);
  next.setUTCMonth(next.getUTCMonth() + 1);
  return { start, end: addDay(next.toISOString().slice(0, 10), -1) };
}

export function reportPeriod(from: string, to: string) {
  const start = new Date(from).getTime();
  const end = new Date(to).getTime();
  const duration = Math.max(end - start, 24 * 60 * 60 * 1000);
  const days = duration / (24 * 60 * 60 * 1000);
  const bucket = days <= 14 ? 'day' : days <= 90 ? 'week' : 'month';
  return {
    bucket: bucket as 'day' | 'week' | 'month',
    days,
    previousFrom: new Date(start - duration).toISOString(),
    previousTo: new Date(start).toISOString(),
  };
}

export function validateRange(from?: string, to?: string) {
  if (
    (from && !Number.isFinite(Date.parse(from))) ||
    (to && !Number.isFinite(Date.parse(to))) ||
    (from &&
      to &&
      (Date.parse(to) <= Date.parse(from) ||
        Date.parse(to) - Date.parse(from) > 3660 * 86400000))
  ) {
    throw new BadRequestException(
      'Rentang tanggal tidak valid (maksimal 10 tahun).',
    );
  }
}

export function budgetCycle(
  day: string,
  cadence: 'daily' | 'weekly' | 'monthly',
) {
  if (cadence === 'daily') return { start: day, end: day };
  if (cadence === 'monthly') return monthRange(day);
  const start = addDay(
    day,
    -((new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7),
  );
  return { start, end: addDay(start, 6) };
}

/** Calendar-month occurrences are derived, not inserted during a GET. */
export function budgetPeriods(
  budget: {
    periodStart: string;
    periodEnd: string;
    periodTimezone: string;
    repeatMonthly?: boolean;
    cadence?: 'daily' | 'weekly' | 'monthly' | null;
  },
  from: string,
  to: string,
) {
  const first = localDay(from, budget.periodTimezone);
  const last = localDay(new Date(Date.parse(to) - 1), budget.periodTimezone);
  const cadence = budget.cadence ?? (budget.repeatMonthly ? 'monthly' : null);
  if (!cadence)
    return budget.periodStart <= last && budget.periodEnd >= first
      ? [{ start: budget.periodStart, end: budget.periodEnd }]
      : [];
  const periods: { start: string; end: string }[] = [];
  let cursor = budgetCycle(
    first > budget.periodStart ? first : budget.periodStart,
    cadence,
  ).start;
  while (cursor <= last) {
    const period = budgetCycle(cursor, cadence);
    periods.push(period);
    cursor = addDay(period.end);
  }
  return periods;
}
