import {
  currentWeekendRange,
  nextCalendarWeekday,
  offsetMinutes,
  toHumanLocal,
  toOffsetIso,
  toShortClock,
} from './local-time.js';

// 2026-09-05T02:00:00Z is 09:00 in Jakarta, 10:00 in Makassar, 11:00 in Jayapura.
const instant = new Date('2026-09-05T02:00:00Z');

describe('local time', () => {
  it('knows the offset of each Indonesian zone', () => {
    expect(offsetMinutes(instant, 'Asia/Jakarta')).toBe(7 * 60);
    expect(offsetMinutes(instant, 'Asia/Makassar')).toBe(8 * 60);
    expect(offsetMinutes(instant, 'Asia/Jayapura')).toBe(9 * 60);
  });

  it('writes the offset ISO the model echoes back', () => {
    expect(toOffsetIso(instant, 'Asia/Jakarta')).toBe(
      '2026-09-05T09:00:00+07:00',
    );
    expect(toOffsetIso(instant, 'Asia/Jayapura')).toBe(
      '2026-09-05T11:00:00+09:00',
    );
  });

  it('round-trips back to the same instant', () => {
    for (const zone of ['Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura']) {
      expect(new Date(toOffsetIso(instant, zone)).toISOString()).toBe(
        instant.toISOString(),
      );
    }
  });

  /** Without the day name, "besok" has nothing to be relative to. */
  it('names the day in Indonesian', () => {
    expect(toHumanLocal(instant, 'Asia/Jakarta')).toBe(
      'Sabtu, 5 September 2026, 09:00',
    );
  });

  it('handles a zone whose date differs from UTC', () => {
    const lateNight = new Date('2026-09-05T17:30:00Z');

    expect(toOffsetIso(lateNight, 'Asia/Jakarta')).toBe(
      '2026-09-06T00:30:00+07:00',
    );
    expect(toHumanLocal(lateNight, 'Asia/Jakarta')).toBe(
      'Minggu, 6 September 2026, 00:30',
    );
  });

  it('survives a zone that is not on a whole hour', () => {
    expect(toOffsetIso(instant, 'Asia/Kolkata')).toBe(
      '2026-09-05T07:30:00+05:30',
    );
  });

  it('writes compact clock times in the user locale', () => {
    expect(toShortClock(instant, 'Asia/Jakarta')).toBe('09.00');
    expect(toShortClock(instant, 'Asia/Jakarta', 'en-US')).toBe('9:00 AM');
  });

  it('calculates this weekend as the nearest local Saturday through Sunday', () => {
    expect(currentWeekendRange(new Date('2026-09-21T14:15:00Z'), 'Asia/Jakarta')).toEqual({
      dueAfter: '2026-09-26T00:00:00+07:00',
      dueBefore: '2026-09-27T23:59:59+07:00',
    });
    expect(currentWeekendRange(new Date('2026-09-27T05:00:00Z'), 'Asia/Jakarta')).toEqual({
      dueAfter: '2026-09-26T00:00:00+07:00',
      dueBefore: '2026-09-27T23:59:59+07:00',
    });
  });

  it('calculates weekdays in the following calendar week', () => {
    const monday = new Date('2026-09-21T14:15:00Z');
    expect(nextCalendarWeekday(monday, 'Asia/Jakarta', 5)).toBe('2026-10-02');
    expect(nextCalendarWeekday(monday, 'Asia/Jakarta', 0)).toBe('2026-10-04');

    const sunday = new Date('2026-09-27T05:00:00Z');
    expect(nextCalendarWeekday(sunday, 'Asia/Jakarta', 1)).toBe('2026-09-28');
  });
});
