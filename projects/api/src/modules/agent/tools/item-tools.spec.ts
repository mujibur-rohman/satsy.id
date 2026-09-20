import type { Item, User } from '../../../database/entities/index.js';
import type { ItemsService } from '../../items/items.service.js';
import { SearchItemsTool } from './item-tools.js';

const user = {
  id: 'user-1',
  locale: 'id-ID',
  timezone: 'Asia/Jakarta',
} as User;

const cardReminder = {
  id: '0198f1aa-bbbb-7ccc-8ddd-eeeeeeeeeeee',
  userId: user.id,
  kind: 'reminder',
  status: 'active',
  title: 'Bayar kartu credit',
  body: null,
  dueAt: new Date('2026-09-23T01:30:00.000Z'),
  endsAt: null,
  allDay: false,
  recurrence: null,
  recurrenceUntil: null,
  leadMinutes: null,
  notifiedAt: null,
  priority: 3,
  tags: [],
} as Item;

describe('SearchItemsTool recovery', () => {
  it('tells the model not to filter a status transition by its destination', () => {
    const tool = new SearchItemsTool({} as ItemsService);
    const status = tool.definition.parameters.properties?.status as { description?: string };

    expect(status.description).toContain('Use null for status changes');
    expect(status.description).toContain('active, in_progress, and snoozed');
    expect(status.description).toContain('never use the requested destination status');
  });

  it('matches Indonesian kredit with a stored credit spelling', async () => {
    const list = vi.fn(async (_userId: string, query: { q?: string }) =>
      query.q === 'credit' ? [[cardReminder], 1] : [[], 0]);
    const tool = new SearchItemsTool({ list } as unknown as ItemsService);

    const result = JSON.parse(await tool.run({
      query: 'bayar kartu kredit', kind: 'reminder', status: null,
      due_after: null, due_before: null, offset: 0,
    }, { user, now: new Date('2026-09-20T08:00:00.000Z') }));

    expect(result).toMatchObject({ total: 1, items: [{ title: 'Bayar kartu credit' }] });
    expect(list).toHaveBeenCalledWith(user.id, expect.objectContaining({ q: 'credit' }));
  });

  it('drops an inferred date range before claiming the item is missing', async () => {
    const list = vi.fn(async (_userId: string, query: {
      q?: string; dueAfter?: string; dueBefore?: string;
    }) => query.q === 'bayar kartu credit' && !query.dueAfter && !query.dueBefore
      ? [[cardReminder], 1]
      : [[], 0]);
    const tool = new SearchItemsTool({ list } as unknown as ItemsService);

    const result = JSON.parse(await tool.run({
      query: 'bayar kartu credit', kind: 'reminder', status: null,
      due_after: '2026-01-01T00:00:00+07:00',
      due_before: '2026-09-20T23:59:59+07:00', offset: 0,
    }, { user, now: new Date('2026-09-20T08:00:00.000Z') }));

    expect(result).toMatchObject({ total: 1, items: [{ title: 'Bayar kartu credit' }] });
    expect(list).toHaveBeenCalledWith(user.id, expect.objectContaining({
      q: 'bayar kartu credit', dueAfter: undefined, dueBefore: undefined,
    }));
  });
});
