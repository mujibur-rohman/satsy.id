/**
 * The current time, written the way the model needs it to compute "besok jam 9".
 *
 * All of it goes in the last message and nowhere else. Putting the clock in
 * the developer instructions is the single most common way prompt caching is
 * lost — every request would change byte one of the prefix
 * (04-desain-ai-agent.md §3).
 */
const MONTHS_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const DAYS_ID = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
];
const MONTHS_EN = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const DAYS_EN = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

interface LocalParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  weekday: number;
}

function partsIn(date: Date, timeZone: string): LocalParts {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    weekday: 'short',
  });

  const parts = Object.fromEntries(
    formatter.formatToParts(date).map((part) => [part.type, part.value]),
  );

  return {
    year: Number(parts.year),
    month: Number(parts.month),
    // `hour12: false` can render midnight as 24; Date.UTC handles the rollover.
    day: Number(parts.day),
    hour: Number(parts.hour) % 24,
    minute: Number(parts.minute),
    second: Number(parts.second),
    weekday: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(
      parts.weekday ?? 'Sun',
    ),
  };
}

/** Minutes east of UTC for this instant in this zone. */
export function offsetMinutes(date: Date, timeZone: string): number {
  const local = partsIn(date, timeZone);
  const asIfUtc = Date.UTC(
    local.year,
    local.month - 1,
    local.day,
    local.hour,
    local.minute,
    local.second,
  );

  return Math.round((asIfUtc - date.getTime()) / 60_000);
}

/** `2026-09-05T09:00:00+07:00` — what the model echoes back in `due_at`. */
export function toOffsetIso(date: Date, timeZone: string): string {
  const local = partsIn(date, timeZone);
  const offset = offsetMinutes(date, timeZone);
  const sign = offset < 0 ? '-' : '+';
  const absolute = Math.abs(offset);
  const pad = (value: number, width = 2): string =>
    String(value).padStart(width, '0');

  return (
    `${pad(local.year, 4)}-${pad(local.month)}-${pad(local.day)}` +
    `T${pad(local.hour)}:${pad(local.minute)}:${pad(local.second)}` +
    `${sign}${pad(Math.floor(absolute / 60))}:${pad(absolute % 60)}`
  );
}

/** `Sabtu, 5 September 2026, 20:15` — the day name is what makes "besok" resolvable. */
export function toHumanLocal(
  date: Date,
  timeZone: string,
  locale: 'id-ID' | 'en-US' = 'id-ID',
): string {
  const local = partsIn(date, timeZone);
  const pad = (value: number): string => String(value).padStart(2, '0');
  const days = locale === 'en-US' ? DAYS_EN : DAYS_ID;
  const months = locale === 'en-US' ? MONTHS_EN : MONTHS_ID;

  return (
    `${days[local.weekday]}, ${local.day} ${months[local.month - 1]} ${local.year}, ` +
    `${pad(local.hour)}:${pad(local.minute)}`
  );
}

/**
 * `Senin 2026-11-30 (hari ini); Selasa 2026-12-01 (besok); …` for 14 days.
 * The model looks a weekday up here instead of calculating its date.
 */
export function upcomingDays(
  now: Date,
  timeZone: string,
  locale: 'id-ID' | 'en-US' = 'id-ID',
): string {
  const local = partsIn(now, timeZone);
  const english = locale === 'en-US';
  const names = english ? DAYS_EN : DAYS_ID;
  const labels = english ? [' (today)', ' (tomorrow)'] : [' (hari ini)', ' (besok)'];

  return Array.from({ length: 14 }, (_, index) => {
    const day = new Date(Date.UTC(local.year, local.month - 1, local.day + index, 12));
    return `${names[day.getUTCDay()]} ${day.toISOString().slice(0, 10)}${labels[index] ?? ''}`;
  }).join('; ');
}

/** A compact clock time in the user's locale. */
export function toShortClock(
  date: Date,
  timeZone: string,
  locale: string | undefined = 'id-ID',
): string {
  const local = partsIn(date, timeZone);
  const pad = (value: number): string => String(value).padStart(2, '0');

  if (locale === 'en-US') {
    const hour = local.hour % 12 || 12;
    const period = local.hour < 12 ? 'AM' : 'PM';
    return `${hour}:${pad(local.minute)} ${period}`;
  }

  return `${pad(local.hour)}.${pad(local.minute)}`;
}

/** Inclusive Saturday–Sunday range for the weekend containing the next Sunday. */
export function currentWeekendRange(
  now: Date,
  timeZone: string,
): { dueAfter: string; dueBefore: string } {
  const local = partsIn(now, timeZone);
  const daysToSaturday = local.weekday === 0 ? -1 : (6 - local.weekday + 7) % 7;
  const calendar = new Date(Date.UTC(local.year, local.month - 1, local.day + daysToSaturday, 12));
  const year = calendar.getUTCFullYear();
  const month = calendar.getUTCMonth();
  const day = calendar.getUTCDate();
  const instantAt = (dayOffset: number, hour: number, minute: number, second: number): Date => {
    const localAsUtc = Date.UTC(year, month, day + dayOffset, hour, minute, second);
    let instant = new Date(localAsUtc);
    for (let attempt = 0; attempt < 3; attempt += 1) {
      instant = new Date(localAsUtc - offsetMinutes(instant, timeZone) * 60_000);
    }
    return instant;
  };

  return {
    dueAfter: toOffsetIso(instantAt(0, 0, 0, 0), timeZone),
    dueBefore: toOffsetIso(instantAt(1, 23, 59, 59), timeZone),
  };
}

/** YYYY-MM-DD for a weekday in the Monday–Sunday calendar week after this one. */
export function nextCalendarWeekday(now: Date, timeZone: string, weekday: number): string {
  const local = partsIn(now, timeZone);
  const daysUntilNextMonday = local.weekday === 0 ? 1 : 8 - local.weekday;
  const offsetInsideWeek = weekday === 0 ? 6 : weekday - 1;
  const target = new Date(Date.UTC(
    local.year,
    local.month - 1,
    local.day + daysUntilNextMonday + offsetInsideWeek,
    12,
  ));
  const pad = (value: number): string => String(value).padStart(2, '0');
  return `${target.getUTCFullYear()}-${pad(target.getUTCMonth() + 1)}-${pad(target.getUTCDate())}`;
}
