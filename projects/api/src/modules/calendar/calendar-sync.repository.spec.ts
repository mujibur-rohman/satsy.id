import { googleEventToItem } from './calendar-sync.repository.js';

describe('googleEventToItem', () => {
  it('maps a timed event and keeps useful details', () => {
    const item = googleEventToItem(
      {
        id: 'event-1',
        summary: 'Rapat produk',
        description: 'Bawa laporan mingguan',
        location: 'Ruang Merapi',
        start: { dateTime: '2026-09-10T09:00:00+07:00' },
        end: { dateTime: '2026-09-10T10:00:00+07:00' },
      },
      'Asia/Jakarta',
    );

    expect(item).toMatchObject({
      title: 'Rapat produk',
      body: 'Bawa laporan mingguan\n\nLokasi: Ruang Merapi',
      allDay: false,
    });
    expect(item?.dueAt.toISOString()).toBe('2026-09-10T02:00:00.000Z');
    expect(item?.endsAt.toISOString()).toBe('2026-09-10T03:00:00.000Z');
  });

  it('turns Google exclusive all-day dates into local-midnight instants', () => {
    const item = googleEventToItem(
      {
        id: 'event-2',
        start: { date: '2026-09-10' },
        end: { date: '2026-09-12' },
      },
      'Asia/Jakarta',
    );

    expect(item?.allDay).toBe(true);
    expect(item?.dueAt.toISOString()).toBe('2026-09-09T17:00:00.000Z');
    expect(item?.endsAt.toISOString()).toBe('2026-09-11T17:00:00.000Z');
  });

  it('skips malformed events instead of creating unscheduled rows', () => {
    expect(
      googleEventToItem(
        { id: 'event-3', start: { dateTime: 'not-a-date' } },
        'Asia/Jakarta',
      ),
    ).toBeNull();
  });
});
