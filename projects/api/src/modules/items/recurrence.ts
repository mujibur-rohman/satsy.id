import rrule from 'rrule';
import { offsetMinutes } from '../agent/local-time.js';

// `rrule` 2.x ships CommonJS without an exports map, so Node cannot see its
// named exports from ESM. The default import is the documented way in.
const { rrulestr } = rrule;

/**
 * RRULE (RFC 5545), not a format of our own — 03-model-data.md is explicit
 * that inventing one ends in rewriting the parser the first time somebody asks
 * for "every Monday and Thursday except public holidays".
 *
 * Occurrences are walked on the user's wall clock rather than on UTC. The BY*
 * parts name calendar fields — "the 19th", "Monday" — and rrule reads those
 * fields off the UTC clock, so a birthday at 00:29 Jakarta (17:29 UTC the day
 * before) walked under `BYMONTHDAY=19` lands on the 20th locally. Converting
 * to a floating wall-clock time before the walk and back afterwards keeps both
 * the date and the clock time the user asked for, in any zone and across a
 * daylight-saving change.
 */

/** The same wall-clock reading, moved so that its UTC fields carry it. */
function toFloating(date: Date, timeZone: string): Date {
  return new Date(date.getTime() + offsetMinutes(date, timeZone) * 60_000);
}

/** The instant whose wall-clock reading in `timeZone` is this floating date. */
function fromFloating(floating: Date, timeZone: string): Date {
  // The first guess reads the offset at the wrong instant; the correction
  // settles it, and the second pass covers a guess that crossed a change of
  // offset on its way.
  let instant = new Date(
    floating.getTime() - offsetMinutes(floating, timeZone) * 60_000,
  );

  for (let i = 0; i < 2; i++) {
    const drift = floating.getTime() - toFloating(instant, timeZone).getTime();

    if (drift === 0) break;

    instant = new Date(instant.getTime() + drift);
  }

  return instant;
}

export function isValidRecurrence(rule: string, dtstart = new Date()): boolean {
  try {
    rrulestr(rule, { dtstart });

    return true;
  } catch {
    return false;
  }
}

/**
 * The first occurrence strictly after `after`, or null when the rule has run
 * out. Invalid dates are skipped by RRULE itself: a monthly rule on the 31st
 * simply has no February occurrence (F03 §7).
 */
export function nextOccurrence(
  rule: string,
  dtstart: Date,
  after: Date,
  timeZone: string,
): Date | null {
  return walk(rule, dtstart, after, timeZone, false);
}

/**
 * The occurrence a rule actually starts on.
 *
 * `dtstart` fixes the clock time the user asked for, `from` is the earliest
 * moment allowed. The two differ whenever the date someone wrote is not a date
 * their rule produces: "tiap Senin jam 9" typed on a Tuesday means next
 * Monday, and storing the Tuesday would fire once on the wrong day before the
 * rule took over (F03 §7).
 */
export function firstOccurrence(
  rule: string,
  dtstart: Date,
  from: Date,
  timeZone: string,
): Date | null {
  return walk(rule, dtstart, from, timeZone, true);
}

function walk(
  rule: string,
  dtstart: Date,
  from: Date,
  timeZone: string,
  inclusive: boolean,
): Date | null {
  try {
    const occurrence = rrulestr(rule, {
      dtstart: toFloating(dtstart, timeZone),
    }).after(toFloating(from, timeZone), inclusive);

    return occurrence ? fromFloating(occurrence, timeZone) : null;
  } catch {
    return null;
  }
}
