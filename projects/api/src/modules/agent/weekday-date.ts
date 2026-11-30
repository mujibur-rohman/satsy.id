import { offsetMinutes, toOffsetIso } from './local-time.js';

/** Index matches `Date.getUTCDay()`. */
export const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'] as const;

const DAY_MS = 86_400_000;
const HAS_OFFSET = /T.*(?:Z|[+-]\d{2}:?\d{2})$/iu;
const MONTHS = 'jan(?:uari|uary)?|feb(?:ruari|ruary)?|mar(?:et|ch)?|apr(?:il)?|mei|may|jun[ie]?|jul[iy]?|agu(?:stus)?|aug(?:ust)?|sep(?:tember)?|okt(?:ober)?|oct(?:ober)?|nov(?:ember)?|des(?:ember)?|dec(?:ember)?';
const SCHEDULE_WORDS = new RegExp(
  "\\b(?:jam|pukul|hari|tanggal|tgl|wib|wita|wit|pagi|siang|sore|malam|senin|selasa|rabu|kamis|jumat|jum'at|sabtu|minggu" +
    '|at|on|am|pm|(?:mon|tues|wednes|thurs|fri|satur|sun)day|' + MONTHS + ')\\b|[\\d\\s.,:;()/·–-]', 'giu');

const weekdayOf = (date: string): number => new Date(`${date}T12:00:00Z`).getUTCDay();

function shiftDays(value: string, days: number, timeZone: string): string {
  // Without an offset there is no instant to convert; only the date changes.
  if (!HAS_OFFSET.test(value)) {
    const date = new Date(Date.parse(`${value.slice(0, 10)}T12:00:00Z`) + days * DAY_MS);
    return `${date.toISOString().slice(0, 10)}${value.slice(10)}`;
  }
  // Keep the local clock even when the offset changes between the two dates.
  const localAsUtc = Date.parse(`${toOffsetIso(new Date(value), timeZone).slice(0, 19)}Z`) + days * DAY_MS;
  let instant = new Date(localAsUtc);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    instant = new Date(localAsUtc - offsetMinutes(instant, timeZone) * 60_000);
  }
  return toOffsetIso(instant, timeZone);
}

/** True for "Jam 16.00, Sabtu, 4 Des 2026", false once it holds any other detail. */
function onlyRepeatsDate(body: string, localDate: string): boolean {
  const namesDate = new RegExp(`\\b0?${Number(localDate.slice(8))}\\s+(?:${MONTHS})\\b`, 'iu');
  return namesDate.test(body) && body.replace(SCHEDULE_WORDS, '') === '';
}

/**
 * The model says which weekday the user named (`due_weekday`) and separately
 * calculates `due_at`. When the two disagree, the user's weekday wins: the
 * date moves to the nearest such day, so a week the model chose on purpose
 * stays the same, and never into the past. The clock and duration stay too.
 *
 * Recurring items are left alone: their first date comes from the RRULE.
 */
export function alignToWeekday(
  args: Record<string, unknown>,
  now: Date,
  timeZone: string,
): Record<string, unknown> {
  const { due_weekday: named, due_at: dueAt, ends_at: endsAt, recurrence } = args;
  const weekday = WEEKDAYS.indexOf(named as (typeof WEEKDAYS)[number]);
  if (weekday < 0 || typeof dueAt !== 'string' || !Number.isFinite(Date.parse(dueAt))) return args;
  if (typeof recurrence === 'string' && recurrence && recurrence !== 'none') return args;

  const hasOffset = HAS_OFFSET.test(dueAt);
  const localDate = hasOffset ? toOffsetIso(new Date(dueAt), timeZone).slice(0, 10) : dueAt.slice(0, 10);
  const ahead = (weekday - weekdayOf(localDate) + 7) % 7;
  if (ahead === 0) return args;

  let days = ahead > 3 ? ahead - 7 : ahead;
  const moved = shiftDays(dueAt, days, timeZone);
  const past = hasOffset && args.all_day !== true
    ? Date.parse(moved) <= now.getTime()
    : moved.slice(0, 10) < toOffsetIso(now, timeZone).slice(0, 10);
  if (past) days += 7;

  return {
    ...args,
    due_at: shiftDays(dueAt, days, timeZone),
    ...(typeof endsAt === 'string' && Number.isFinite(Date.parse(endsAt))
      ? { ends_at: shiftDays(endsAt, days, timeZone) }
      : {}),
    ...(typeof args.body === 'string' && onlyRepeatsDate(args.body, localDate) ? { body: null } : {}),
  };
}
