import { describe, expect, it } from 'vitest';
import { recurrenceText } from './recurrence-text.js';

describe('recurrenceText', () => {
  const tz = 'Asia/Jakarta';
  it('describes common rules in Indonesian without leaking RRULE', () => {
    expect(recurrenceText('FREQ=DAILY', null, false, tz)).toBe('Setiap hari');
    expect(recurrenceText('FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR', null, false, tz)).toBe('Setiap hari kerja (Senin–Jumat)');
    expect(recurrenceText('FREQ=WEEKLY;BYDAY=FR', '2026-12-31T23:59:00+07:00', false, tz)).toBe('Setiap Jumat sampai 31 Desember 2026');
    expect(recurrenceText('FREQ=MONTHLY;BYMONTHDAY=25', null, false, tz)).toBe('Tiap tanggal 25');
    expect(recurrenceText('RRULE:FREQ=SECONDLY', null, false, tz)).toBe('Berulang');
  });
  it('speaks English for en-US', () => {
    expect(recurrenceText('FREQ=WEEKLY;BYDAY=MO', null, true, tz)).toBe('Every Monday');
  });
});
