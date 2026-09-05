import rrule from 'rrule';

// `rrule` 2.x ships CommonJS without an exports map, so Node cannot see its
// named exports from ESM. The default import is the documented way in.
const { rrulestr } = rrule;

/**
 * RRULE (RFC 5545), not a format of our own — 03-model-data.md is explicit
 * that inventing one ends in rewriting the parser the first time somebody asks
 * for "every Monday and Thursday except public holidays".
 *
 * Occurrences are computed in UTC. Indonesia has no daylight saving and every
 * one of its three zones holds a fixed offset, so a UTC walk lands on the same
 * local clock time every occurrence. A user who moves to a zone that does
 * observe DST would drift by an hour across the changeover; fixing that means
 * carrying the timezone into the rule, and F03 already reschedules everything
 * when a user changes timezone.
 */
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
): Date | null {
  try {
    return rrulestr(rule, { dtstart }).after(after, false);
  } catch {
    return null;
  }
}
