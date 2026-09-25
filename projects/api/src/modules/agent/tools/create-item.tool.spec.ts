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
  it.each(['id-ID', 'en-US'])('asks for a missing event start before accessing storage (%s)', async (locale) => {
    const items = {
      createIdempotent: vi.fn(), findScheduleConflicts: vi.fn(),
    } as unknown as ItemsService;
    const result = JSON.parse(await new CreateItemTool(items).run({
      kind: 'event', title: 'Meeting sama client', due_at: null,
    }, { user: { ...user, locale }, now: new Date('2026-09-23T01:47:10Z') }));

    expect(result).toEqual({
      ok: false, code: 'event_start_required',
      reason: locale === 'en-US' ? 'When does the event start?' : 'Acaranya mulai kapan?',
    });
    expect(items.createIdempotent).not.toHaveBeenCalled();
    expect(items.findScheduleConflicts).not.toHaveBeenCalled();
  });
  it.each(['Jam 10 pagi', '10 AM', 'pukul 10.00', 'jam 10 pagi ya'])('does not persist a time-only follow-up as an activity: %s', async (title) => {
    const items = { createIdempotent: vi.fn(), conflictsFor: vi.fn() } as unknown as ItemsService;
    const result = JSON.parse(await new CreateItemTool(items).run({
      kind: 'event', title, due_at: '2026-09-19T10:00:00+07:00',
    }, { user, now: new Date('2026-09-18T16:29:00Z') }));
    expect(result).toMatchObject({ ok: false, code: 'activity_required' });
    expect(items.createIdempotent).not.toHaveBeenCalled();
  });
  it('saves the original meeting and its link when the schedule is complete', async () => {
    const body = 'https://meet.jit.si/nvpmeet';
    const items = { createIdempotent: vi.fn().mockResolvedValue({ item: item({
      kind: 'reminder', title: 'Meeting online', body,
      dueAt: new Date('2026-09-21T03:00:00Z'), endsAt: null,
    }), created: true }), conflictsFor: vi.fn().mockResolvedValue([]) } as unknown as ItemsService;
    const result = JSON.parse(await new CreateItemTool(items).run({
      kind: 'reminder', title: 'Meeting online', body, due_at: '2026-09-21T10:00:00+07:00',
    }, { user, now: new Date('2026-09-18T16:29:00Z') }));
    expect(items.createIdempotent).toHaveBeenCalledWith(user, expect.objectContaining({
      kind: 'reminder', title: 'Meeting online', body, dueAt: '2026-09-21T10:00:00+07:00',
    }));
    expect(result).toMatchObject({ ok: true, title: 'Meeting online', body, due_at: '2026-09-21T10:00:00+07:00' });
  });
  it('drops a note that only paraphrases the event title', async () => {
    const created = item({
      title: 'Lunch sama Rina di Sushi Tei',
      body: null,
    });
    const items = {
      createIdempotent: vi.fn().mockResolvedValue({ item: created, created: true }),
      findScheduleConflicts: vi.fn().mockResolvedValue([]),
      conflictsFor: vi.fn().mockResolvedValue([]),
    } as unknown as ItemsService;

    await new CreateItemTool(items).run({
      kind: 'event',
      title: 'Lunch sama Rina di Sushi Tei',
      body: 'Lunch dengan Rina di Sushi Tei',
      due_at: '2026-09-25T12:00:00+07:00',
      ends_at: '2026-09-25T13:00:00+07:00',
      all_day: false,
      recurrence: null,
      recurrence_until: null,
      lead_minutes: null,
      priority: null,
      tags: ['social', 'lunch'],
    }, { user, now: new Date('2026-09-21T07:49:00Z') });

    expect(items.createIdempotent).toHaveBeenCalledWith(
      user,
      expect.objectContaining({ body: undefined }),
    );
  });
  it('asks before creating an event that overlaps another event', async () => {
    const created = item();
    const existing = item({
      id: '0198f1aa-bbbb-7ccc-8ddd-dddddddddddd',
      title: 'Review mingguan',
      dueAt: new Date('2026-09-10T07:30:00.000Z'),
      endsAt: new Date('2026-09-10T08:30:00.000Z'),
    });
    const items = {
      createIdempotent: vi.fn().mockResolvedValue({ item: created, created: true }),
      findScheduleConflicts: vi.fn().mockResolvedValue([existing]),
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
          tags: [],
        },
        { user, now: new Date('2026-09-09T00:00:00.000Z') },
      ),
    ) as Record<string, unknown>;

    expect(output).toMatchObject({
      ok: false,
      code: 'event_conflict_confirmation_required',
      conflicts: [
        {
          title: 'Review mingguan',
          due_at: '2026-09-10T14:30:00+07:00',
          ends_at: '2026-09-10T15:30:00+07:00',
        },
      ],
    });
    expect(String(output.reason)).toContain('Tetap buat acaranya?');
    expect(items.createIdempotent).not.toHaveBeenCalled();
  });

  it('creates the event after the user confirms the overlap', async () => {
    const created = item();
    const existing = item({
      id: '0198f1aa-bbbb-7ccc-8ddd-dddddddddddd',
      title: 'Review mingguan',
    });
    const items = {
      createIdempotent: vi.fn().mockResolvedValue({ item: created, created: true }),
      findScheduleConflicts: vi.fn().mockResolvedValue([existing]),
      conflictsFor: vi.fn().mockResolvedValue([existing]),
    } as unknown as ItemsService;

    const output = JSON.parse(await new CreateItemTool(items).run({
      kind: 'event', title: 'Meeting Budi',
      due_at: '2026-09-10T14:00:00+07:00',
      ends_at: '2026-09-10T15:00:00+07:00', all_day: false, tags: [],
    }, {
      user, now: new Date('2026-09-09T00:00:00.000Z'),
      allowEventConflict: true,
    }));

    expect(output).toMatchObject({ ok: true, title: 'Meeting Budi' });
    expect(items.findScheduleConflicts).not.toHaveBeenCalled();
    expect(items.createIdempotent).toHaveBeenCalledOnce();
  });

  it('marks a repeated action from the same message as deduplicated', async () => {
    const existing = item();
    const items = {
      createIdempotent: vi.fn().mockResolvedValue({ item: existing, created: false }),
      findScheduleConflicts: vi.fn().mockResolvedValue([]),
      conflictsFor: vi.fn().mockResolvedValue([]),
    } as unknown as ItemsService;

    const output = JSON.parse(await new CreateItemTool(items).run({
      kind: 'event', title: 'Meeting vendor', body: null,
      due_at: '2026-09-24T13:30:00+07:00',
      ends_at: '2026-09-24T15:00:00+07:00', all_day: false,
      recurrence: null, recurrence_until: null, lead_minutes: null,
      priority: null, tags: [],
    }, { user, now: new Date('2026-09-21T07:32:25Z'), messageId: 'message-1' }));

    expect(output).toMatchObject({ ok: true, deduplicated: true, id: existing.id });
  });
});
