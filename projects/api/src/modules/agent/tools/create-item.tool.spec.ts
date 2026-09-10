import type { Item, User } from '../../../database/entities/index.js';
import type { ItemsService } from '../../items/items.service.js';
import { CreateItemTool } from './create-item.tool.js';

const user = {
  id: 'user-1',
  locale: 'id-ID',
  timezone: 'Asia/Jakarta',
} as User;

function item(overrides: Partial<Item> = {}): Item {
  return {
    id: '0198f1aa-bbbb-7ccc-8ddd-eeeeeeeeeeee',
    userId: user.id,
    kind: 'event',
    status: 'active',
    title: 'Meeting Budi',
    contactEmail: null,
    contactPhone: null,
    contactCompany: null,
    targetContactId: null,
    targetLabel: 'Budi',
    dueAt: new Date('2026-09-10T07:00:00.000Z'),
    endsAt: new Date('2026-09-10T08:00:00.000Z'),
    allDay: false,
    recurrence: null,
    recurrenceUntil: null,
    leadMinutes: 15,
    ...overrides,
  } as Item;
}

describe('CreateItemTool event conflicts', () => {
  it('defaults an event to one hour and returns overlapping events', async () => {
    const created = item();
    const existing = item({
      id: '0198f1aa-bbbb-7ccc-8ddd-dddddddddddd',
      title: 'Review mingguan',
      dueAt: new Date('2026-09-10T07:30:00.000Z'),
      endsAt: new Date('2026-09-10T08:30:00.000Z'),
    });
    const items = {
      create: vi.fn().mockResolvedValue(created),
      conflictsFor: vi.fn().mockResolvedValue([existing]),
    } as unknown as ItemsService;
    const tool = new CreateItemTool(items);

    const output = JSON.parse(
      await tool.run(
        {
          kind: 'event',
          title: 'Meeting Budi',
          due_at: '2026-09-10T14:00:00+07:00',
          ends_at: null,
          all_day: false,
          target_label: 'Budi',
          tags: [],
        },
        { user, now: new Date('2026-09-09T00:00:00.000Z') },
      ),
    ) as Record<string, unknown>;

    expect(items.create).toHaveBeenCalledWith(
      user,
      expect.objectContaining({
        dueAt: '2026-09-10T14:00:00+07:00',
        endsAt: '2026-09-10T08:00:00.000Z',
      }),
    );
    expect(output).toMatchObject({
      ok: true,
      ends_at: '2026-09-10T15:00:00+07:00',
      conflicts: [
        {
          title: 'Review mingguan',
          due_at: '2026-09-10T14:30:00+07:00',
          ends_at: '2026-09-10T15:30:00+07:00',
        },
      ],
    });
  });
});
