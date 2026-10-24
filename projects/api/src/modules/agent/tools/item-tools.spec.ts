import type { Item, User } from '../../../database/entities/index.js';
import type { ItemsService } from '../../items/items.service.js';
import { SearchItemsTool, UpdateItemTool } from './item-tools.js';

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

const completedTask = {
  ...cardReminder,
  id: '5398b270-737a-42b9-b80b-003f66953d90',
  kind: 'task',
  status: 'done',
  title: 'revisi deck',
  completedAt: new Date('2026-09-20T16:57:05.200Z'),
  updatedAt: new Date('2026-09-20T16:56:58.916Z'),
} as Item;

describe('SearchItemsTool recovery', () => {
  it('tells the model not to filter a status transition by its destination', () => {
    const tool = new SearchItemsTool({} as ItemsService);
    const status = tool.definition.parameters.properties?.status as { description?: string };

    expect(status.description).toContain('Use null for status changes');
    expect(status.description).toContain('active, in_progress, and snoozed');
    expect(status.description).toContain('never use the requested destination status');
    expect(status.description).toContain('includes matching done tasks');
  });

  it('finds a named completed task when an open-status search is empty', async () => {
    const list = vi.fn(async (_userId: string, query: { q?: string; status?: string[] }) =>
      query.q === 'revisi deck' && query.status?.includes('done')
        ? [[completedTask], 1]
        : [[], 0]);
    const tool = new SearchItemsTool({ list } as unknown as ItemsService);

    const result = JSON.parse(await tool.run({
      query: 'revisi deck', kind: 'task', status: null,
      due_after: null, due_before: null, offset: 0,
    }, { user, now: new Date('2026-09-21T00:00:00.000Z') }));

    expect(result).toMatchObject({ total: 1, items: [{
      title: 'revisi deck', status: 'done', board_column: 'selesai',
    }] });
    expect(list).toHaveBeenCalledWith(user.id, expect.objectContaining({
      q: 'revisi deck', status: ['done'],
    }));
  });

  it('returns both open and done namesakes so a reopen targets the done task', async () => {
    const openTask = { ...completedTask, id: '7c7662f3-c8ce-4ef7-a1c8-81603e1e0848', status: 'active' } as Item;
    const list = vi.fn(async (_userId: string, query: { q?: string; status?: string[] }) =>
      query.status?.includes('done') ? [[completedTask], 1] : [[openTask], 1]);
    const tool = new SearchItemsTool({ list } as unknown as ItemsService);

    const result = JSON.parse(await tool.run({
      query: 'revisi deck', kind: 'task', status: null,
      due_after: null, due_before: null, offset: 0,
    }, { user, now: new Date('2026-09-21T00:00:00.000Z') }));

    expect(result).toMatchObject({ total: 2 });
    expect(result.items.map((item: { status: string }) => item.status)).toEqual(['active', 'done']);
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

describe('UpdateItemTool field changes', () => {
  it('uses the explicit none sentinel to remove a deadline', async () => {
    const updated = { ...completedTask, dueAt: null } as Item;
    const update = vi.fn().mockResolvedValue(updated);
    const conflictsFor = vi.fn().mockResolvedValue([]);
    const tool = new UpdateItemTool({ update, conflictsFor } as unknown as ItemsService);

    const result = JSON.parse(await tool.run({
      id: completedTask.id,
      due_at: 'none',
    }, { user, now: new Date('2026-09-21T00:00:00.000Z') }));

    expect(update).toHaveBeenCalledWith(user, completedTask.id, { dueAt: null });
    expect(result).toMatchObject({ ok: true, title: 'revisi deck', due_at: null });
    expect(tool.definition.description).toContain('due_at "none"');
  });

  it('shifts the stored deadline by minutes instead of trusting a model-computed date', async () => {
    const stored = { ...completedTask, dueAt: new Date('2026-09-25T10:00:00.000Z'), endsAt: null } as Item;
    const update = vi.fn().mockResolvedValue({ ...stored, dueAt: new Date('2026-09-27T10:00:00.000Z') });
    const findOne = vi.fn().mockResolvedValue(stored);
    const conflictsFor = vi.fn().mockResolvedValue([]);
    const tool = new UpdateItemTool({ update, findOne, conflictsFor } as unknown as ItemsService);

    await tool.run({ id: completedTask.id, shift_minutes: 2880, due_at: '2026-09-21T07:00:00+07:00' },
      { user, now: new Date('2026-09-21T00:00:00.000Z') });

    expect(update).toHaveBeenCalledWith(user, completedTask.id, { dueAt: '2026-09-27T10:00:00.000Z' });
  });

  it('changes only the clock with new_time, keeping the stored date and duration', async () => {
    const stored = { ...completedTask, kind: 'event', dueAt: new Date('2026-10-25T03:00:00.000Z'), endsAt: new Date('2026-10-25T04:00:00.000Z') } as Item;
    const update = vi.fn().mockResolvedValue(stored);
    const findOne = vi.fn().mockResolvedValue(stored);
    const conflictsFor = vi.fn().mockResolvedValue([]);
    const tool = new UpdateItemTool({ update, findOne, conflictsFor } as unknown as ItemsService);

    await tool.run({ id: completedTask.id, new_time: '17:00', due_at: '2026-10-26T17:00:00+07:00' },
      { user, now: new Date('2026-10-24T00:00:00.000Z') });

    expect(update).toHaveBeenCalledWith(user, completedTask.id, {
      dueAt: '2026-10-25T10:00:00.000Z', endsAt: '2026-10-25T11:00:00.000Z',
    });
  });

  it('updates priority using the application priority scale', async () => {
    const updated = { ...completedTask, priority: 1 } as Item;
    const update = vi.fn().mockResolvedValue(updated);
    const conflictsFor = vi.fn().mockResolvedValue([]);
    const tool = new UpdateItemTool({ update, conflictsFor } as unknown as ItemsService);

    const result = JSON.parse(await tool.run({
      id: completedTask.id,
      priority: 1,
    }, { user, now: new Date('2026-09-21T00:00:00.000Z') }));

    expect(update).toHaveBeenCalledWith(user, completedTask.id, { priority: 1 });
    expect(result).toMatchObject({ ok: true, title: 'revisi deck', priority: 1 });
  });

  it('adds and removes tags without replacing unrelated existing tags', async () => {
    const current = { ...completedTask, tags: ['proposal', 'lama'] } as Item;
    const updated = { ...current, tags: ['proposal', 'kantor'] } as Item;
    const findOne = vi.fn().mockResolvedValue(current);
    const update = vi.fn().mockResolvedValue(updated);
    const conflictsFor = vi.fn().mockResolvedValue([]);
    const tool = new UpdateItemTool({ findOne, update, conflictsFor } as unknown as ItemsService);

    const result = JSON.parse(await tool.run({
      id: completedTask.id,
      add_tags: ['kantor'],
      remove_tags: ['lama'],
    }, { user, now: new Date('2026-09-21T00:00:00.000Z') }));

    expect(findOne).toHaveBeenCalledWith(user.id, completedTask.id);
    expect(update).toHaveBeenCalledWith(user, completedTask.id, {
      tags: ['proposal', 'kantor'],
    });
    expect(result).toMatchObject({
      ok: true,
      title: 'revisi deck',
      tags: ['proposal', 'kantor'],
    });
  });
});
