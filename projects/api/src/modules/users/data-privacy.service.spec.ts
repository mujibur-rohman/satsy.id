import type { Item } from '../../database/entities/index.js';
import { itemsCsv } from './data-privacy.service.js';

describe('itemsCsv', () => {
  it('escapes commas, quotes and line breaks for spreadsheet import', () => {
    const item = {
      id: 'item-1',
      kind: 'task',
      status: 'active',
      title: 'Hubungi "Rina", besok',
      body: 'Baris satu\nBaris dua',
      dueAt: new Date('2026-09-08T02:00:00.000Z'),
      endsAt: null,
      allDay: false,
      priority: 2,
      tags: ['kerja', 'penting'],
      createdAt: new Date('2026-09-07T02:00:00.000Z'),
      updatedAt: new Date('2026-09-07T03:00:00.000Z'),
      deletedAt: null,
    } as Item;

    const csv = itemsCsv([item]);

    expect(csv).toContain('"Hubungi ""Rina"", besok"');
    expect(csv).toContain('"Baris satu\nBaris dua"');
    expect(csv).toContain('2026-09-08T02:00:00.000Z');
    expect(csv).toContain('"kerja,penting"');
  });
});
