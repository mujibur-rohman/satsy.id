import { describe, expect, it } from 'vitest';
import { clockHintText, resolveBareClocks } from './clock-hint.js';

const tz = 'Asia/Jakarta';
// 15.00 WIB on Friday 23 Oct 2026.
const afternoon = new Date('2026-10-23T08:00:00Z');
// 06.00 WIB.
const earlyMorning = new Date('2026-10-22T23:00:00Z');

describe('resolveBareClocks', () => {
  it('uses the morning for another day (6–11) and the afternoon for 1–5', () => {
    expect(resolveBareClocks('ingetin besok jam 9 bayar listrik', afternoon, tz)).toEqual([{ phrase: 'jam 9', clock: '09.00' }]);
    expect(resolveBareClocks('meeting Senin jam 3', afternoon, tz)[0]?.clock).toBe('15.00');
    expect(resolveBareClocks('besok jam 12', afternoon, tz)[0]?.clock).toBe('12.00');
    expect(resolveBareClocks('meeting vendor besok pindah ke jam 5', afternoon, tz)[0]?.clock).toBe('17.00');
  });

  it('uses the nearest time still ahead today', () => {
    expect(resolveBareClocks('ingetin telpon ibu jam 8', afternoon, tz)).toEqual([{ phrase: 'jam 8', clock: '20.00', at: '2026-10-23 20.00' }]);
    expect(resolveBareClocks('ingetin telpon ibu jam 8', earlyMorning, tz)[0]?.clock).toBe('08.00');
  });

  it('leaves explicit or non-clock wording to the user', () => {
    expect(resolveBareClocks('besok jam 9 pagi', afternoon, tz)).toEqual([]);
    expect(resolveBareClocks('nanti malam jam 8', afternoon, tz)).toEqual([]);
    expect(resolveBareClocks('ingetin 1 jam sebelum meeting', afternoon, tz)).toEqual([]);
    expect(resolveBareClocks('ingetin jam 9an bayar listrik', afternoon, tz)).toEqual([]);
    expect(resolveBareClocks('ingetin tadi jam 8 bayar parkir', afternoon, tz)).toEqual([]);
  });

  it('places a 24-hour clock today, or tomorrow once it has passed', () => {
    expect(resolveBareClocks('ingetin jam 21.30', afternoon, tz)).toEqual([{ phrase: 'jam 21.30', clock: '21.30', day: 'today' }]);
    expect(resolveBareClocks('ingetin jam 13.00', afternoon, tz)[0]?.day).toBe('tomorrow');
    expect(resolveBareClocks('besok jam 21.30', afternoon, tz)).toEqual([]);
  });

  it('writes an instruction only when something was resolved', () => {
    expect(clockHintText([], false)).toBeUndefined();
    expect(clockHintText([{ phrase: 'jam 9', clock: '09.00' }], false)).toContain('"jam 9" = 09.00');
  });
});
