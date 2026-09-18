import {
  firstOccurrence,
  isValidRecurrence,
  nextOccurrence,
} from './recurrence.js';

const at = (year: number, month: number, day: number, hour = 2): Date =>
  new Date(Date.UTC(year, month - 1, day, hour));

const JAKARTA = 'Asia/Jakarta';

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
      JAKARTA,
    );

    expect(next?.toISOString()).toBe(at(2026, 10, 1).toISOString());
  });

  /** F03 §7: an occurrence that does not exist is skipped, not clamped. */
  it('skips a 31st that a month does not have', () => {
    const next = nextOccurrence(
      'FREQ=MONTHLY;BYMONTHDAY=31',
      at(2026, 1, 31),
      at(2026, 2, 1),
      JAKARTA,
    );

    expect(next?.toISOString().slice(0, 10)).toBe('2026-03-31');
  });

  /**
   * The bug this walk exists for: 00:29 in Jakarta is the previous day in UTC,
   * so a UTC walk of `BYMONTHDAY=19` used to answer the 20th.
   */
  it('reads BY* parts off the local calendar, not the UTC one', () => {
    // 2026-09-19T00:29 in Jakarta.
    const birthday = new Date('2026-09-18T17:29:00.000Z');

    expect(
      firstOccurrence(
        'FREQ=YEARLY;BYMONTH=9;BYMONTHDAY=19',
        birthday,
        birthday,
        JAKARTA,
      )?.toISOString(),
    ).toBe(birthday.toISOString());
    expect(
      nextOccurrence(
        'FREQ=YEARLY;BYMONTH=9;BYMONTHDAY=19',
        birthday,
        birthday,
        JAKARTA,
      )?.toISOString(),
    ).toBe('2027-09-18T17:29:00.000Z');
  });

  it('keeps the same local clock time across occurrences', () => {
    // 09:00 in Asia/Jakarta is 02:00 UTC, and stays there.
    const next = nextOccurrence(
      'FREQ=WEEKLY;BYDAY=MO',
      at(2026, 9, 7),
      at(2026, 9, 7),
      JAKARTA,
    );

    expect(next?.getUTCHours()).toBe(2);
  });

  /**
   * The date someone writes and the date their rule produces are not the same
   * date: "tiap Senin jam 9" typed on a Tuesday starts next Monday.
   */
  it('starts a weekly rule on the day the rule names, not the day it was written', () => {
    const tuesday = at(2026, 9, 8);

    expect(
      firstOccurrence(
        'FREQ=WEEKLY;BYDAY=MO',
        tuesday,
        tuesday,
        JAKARTA,
      )?.toISOString(),
    ).toBe(at(2026, 9, 14).toISOString());
  });

  it('starts a monthly rule on its own day of the month', () => {
    const seventh = at(2026, 9, 7);

    expect(
      firstOccurrence(
        'FREQ=MONTHLY;BYMONTHDAY=25',
        seventh,
        seventh,
        JAKARTA,
      )?.toISOString(),
    ).toBe(at(2026, 9, 25).toISOString());
  });

  it('keeps a date the rule already agrees with', () => {
    const monday = at(2026, 9, 7);

    expect(
      firstOccurrence(
        'FREQ=WEEKLY;BYDAY=MO',
        monday,
        monday,
        JAKARTA,
      )?.toISOString(),
    ).toBe(monday.toISOString());
    expect(
      firstOccurrence('FREQ=DAILY', monday, monday, JAKARTA)?.toISOString(),
    ).toBe(monday.toISOString());
  });

  /** The clock time comes from dtstart even when the search starts later. */
  it('keeps the requested time of day when catching up from the past', () => {
    const nineAm = at(2026, 9, 1, 2);
    const first = firstOccurrence(
      'FREQ=DAILY',
      nineAm,
      at(2026, 9, 6, 17),
      JAKARTA,
    );

    expect(first?.toISOString()).toBe(at(2026, 9, 7, 2).toISOString());
  });

  it('returns null once a bounded rule is exhausted', () => {
    const next = nextOccurrence(
      'FREQ=DAILY;COUNT=3',
      at(2026, 9, 1),
      at(2026, 9, 10),
      JAKARTA,
    );

    expect(next).toBeNull();
  });
});
