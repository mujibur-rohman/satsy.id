/**
 * The current time, written the way the model needs it to compute "besok jam 9".
 *
 * All of it goes in the last message and nowhere else. Putting the clock in
 * the developer instructions is the single most common way prompt caching is
 * lost — every request would change byte one of the prefix
 * (04-desain-ai-agent.md §3).
 */
const MONTHS = [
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

const DAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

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
export function toHumanLocal(date: Date, timeZone: string): string {
  const local = partsIn(date, timeZone);
  const pad = (value: number): string => String(value).padStart(2, '0');

  return (
    `${DAYS[local.weekday]}, ${local.day} ${MONTHS[local.month - 1]} ${local.year}, ` +
    `${pad(local.hour)}:${pad(local.minute)}`
  );
}

/** `09.00` — the way Asisten writes a clock time (F09-usulan §3.1). */
export function toShortClock(date: Date, timeZone: string): string {
  const local = partsIn(date, timeZone);
  const pad = (value: number): string => String(value).padStart(2, '0');

  return `${pad(local.hour)}.${pad(local.minute)}`;
}
