import type { Item } from '../../database/entities/index.js';
import { toGoogleEvent } from './calendar-outbound.service.js';

function event(overrides: Partial<Item> = {}): Item {
  return {
    id: '0198f1aa-bbbb-7ccc-8ddd-eeeeeeeeeeee',
    title: 'Rapat produk',
    body: 'Bawa laporan',
    dueAt: new Date('2026-09-10T02:00:00.000Z'),
    endsAt: new Date('2026-09-10T03:00:00.000Z'),
    allDay: false,
    recurrence: null,
    ...overrides,
  } as Item;
}

describe('toGoogleEvent', () => {
  it('maps a timed Satsy event with its stable local identity', () => {
    expect(toGoogleEvent(event(), 'Asia/Jakarta', 'stable-google-id')).toEqual({
      id: 'stable-google-id',
      summary: 'Rapat produk',
      description: 'Bawa laporan',
      start: {
        dateTime: '2026-09-10T02:00:00.000Z',
        timeZone: 'Asia/Jakarta',
      },
      end: {
        dateTime: '2026-09-10T03:00:00.000Z',
        timeZone: 'Asia/Jakarta',
      },
      recurrence: undefined,
      extendedProperties: {
        private: { satsyItemId: '0198f1aa-bbbb-7ccc-8ddd-eeeeeeeeeeee' },
      },
    });
  });

  it('keeps Google all-day end dates exclusive in the user timezone', () => {
    const result = toGoogleEvent(
      event({
        allDay: true,
        dueAt: new Date('2026-09-09T17:00:00.000Z'),
        endsAt: new Date('2026-09-11T17:00:00.000Z'),
      }),
      'Asia/Jakarta',
    );

    expect(result.start).toEqual({ date: '2026-09-10' });
    expect(result.end).toEqual({ date: '2026-09-12' });
  });

  it('passes an RFC 5545 recurrence rule to Google', () => {
    const result = toGoogleEvent(
      event({ recurrence: 'FREQ=WEEKLY;BYDAY=MO' }),
      'Asia/Jakarta',
    );

    expect(result.recurrence).toEqual(['RRULE:FREQ=WEEKLY;BYDAY=MO']);
  });
});
