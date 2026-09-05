import { isValidRecurrence, nextOccurrence } from './recurrence.js';

const at = (year: number, month: number, day: number, hour = 2): Date =>
  new Date(Date.UTC(year, month - 1, day, hour));

describe('recurrence', () => {
  it('accepts a standard RRULE', () => {
    expect(isValidRecurrence('FREQ=MONTHLY;BYMONTHDAY=1')).toBe(true);
    expect(isValidRecurrence('FREQ=WEEKLY;BYDAY=MO,TH')).toBe(true);
  });

  it('rejects a rule it cannot parse', () => {
    expect(isValidRecurrence('every monday please')).toBe(false);
    expect(isValidRecurrence('FREQ=NEVER')).toBe(false);
  });

  it('finds the next monthly occurrence', () => {
    const next = nextOccurrence(
      'FREQ=MONTHLY;BYMONTHDAY=1',
      at(2026, 9, 1),
      at(2026, 9, 5),
    );

    expect(next?.toISOString()).toBe(at(2026, 10, 1).toISOString());
  });

  /** F03 §7: an occurrence that does not exist is skipped, not clamped. */
  it('skips a 31st that a month does not have', () => {
    const next = nextOccurrence(
      'FREQ=MONTHLY;BYMONTHDAY=31',
      at(2026, 1, 31),
      at(2026, 2, 1),
    );

    expect(next?.toISOString().slice(0, 10)).toBe('2026-03-31');
  });

  it('keeps the same local clock time across occurrences', () => {
    // 09:00 in Asia/Jakarta is 02:00 UTC, and stays there: no DST anywhere in
    // Indonesia, so the UTC walk never drifts.
    const next = nextOccurrence(
      'FREQ=WEEKLY;BYDAY=MO',
      at(2026, 9, 7),
      at(2026, 9, 7),
    );

    expect(next?.getUTCHours()).toBe(2);
  });

  it('returns null once a bounded rule is exhausted', () => {
    const next = nextOccurrence(
      'FREQ=DAILY;COUNT=3',
      at(2026, 9, 1),
      at(2026, 9, 10),
    );

    expect(next).toBeNull();
  });
});
