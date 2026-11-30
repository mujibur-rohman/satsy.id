import type { ConfigService } from '@nestjs/config';
import { describe, expect, it, vi } from 'vitest';
import type { AgentConfig } from '../../../config/configuration.js';
import type { Item, User } from '../../../database/entities/index.js';
import type { ItemsService } from '../../items/items.service.js';
import type { MemoriesService } from '../../memories/memories.service.js';
import { AgentService } from '../agent.service.js';
import type { ResponsesClient } from '../responses-client.js';
import type { Intent } from '../semantic-router.js';
import { turnMessage } from '../prompt.js';
import { CreateItemTool } from '../tools/create-item.tool.js';
import { UpdateItemTool } from '../tools/item-tools.js';
import { alignToWeekday } from '../weekday-date.js';

const config = { routerMode: 'enforce', routerPercent: 100, routerModel: 'test-router', degradedModel: 'test',
  complexModel: 'test', routerTimeoutMs: 100, maxOutputTokens: 4096 } as AgentConfig;
const usage = { inputTokens: 10, outputTokens: 5, cachedTokens: 0, reasoningTokens: 0 };
const user = { id: 'user', locale: 'id-ID', timezone: 'Asia/Jakarta' } as User;
// Monday 30 November 2026, 09.40 WIB.
const monday = new Date('2026-11-30T02:40:00Z');
const ITEM_ID = '0198f1aa-bbbb-7ccc-8ddd-eeeeeeeeeeee';

const createIntent: Intent = {
  scope: 'in_scope', confidence: 0.96, needsClarification: false, conversation: 'none', effort: 'simple',
  needsMemory: false, hasOutOfScopePart: false, allResults: false, readMode: 'none', requestedLimit: null,
  dueAfter: null, dueBefore: null, timePreset: 'none', mutationDatePreset: 'none',
  actions: [{ entity: 'reminder', operation: 'create', explicitMutation: true }],
};

describe('a named weekday decides the saved date', () => {
  it('saves "sabtu besok" on Saturday when the model writes Friday’s date', async () => {
    const client = { isConfigured: true, create: vi.fn()
      .mockResolvedValueOnce({ text: null, refusal: null, usage, toolCalls: [{ type: 'function_call', call_id: 'route',
        name: 'classify_intent', arguments: JSON.stringify(createIntent) }] })
      .mockResolvedValueOnce({ text: null, usage, toolCalls: [{ type: 'function_call', call_id: 'create',
        // Reproduces the report: the user's day is right, the calculated date is not.
        name: 'create_item', arguments: JSON.stringify({ kind: 'reminder', title: 'Padel', body: 'Jam 16.00, Sabtu, 4 Des 2026',
          due_weekday: 'saturday', due_at: '2026-12-04T16:00:00+07:00', ends_at: null, all_day: null,
          recurrence: null, recurrence_until: null, lead_minutes: 60, priority: null, tags: ['padel', 'olahraga'] }) }] })
      .mockResolvedValueOnce({ text: 'Pengingat Padel sudah terpasang.', toolCalls: [], usage }) };
    const createIdempotent = vi.fn((_user: User, input: Record<string, unknown>) => Promise.resolve({
      created: true,
      item: { ...input, id: 'padel', dueAt: new Date(String(input.dueAt)), endsAt: null } as unknown as Item,
    }));
    const items = { createIdempotent, conflictsFor: vi.fn().mockResolvedValue([]) } as unknown as ItemsService;
    const agent = new AgentService(client as unknown as ResponsesClient, [new CreateItemTool(items)],
      { isConfigured: false } as MemoriesService, { getOrThrow: () => config } as unknown as ConfigService);

    const reply = await agent.respond({ user, preference: null, text: 'Jam 4 sore', now: monday,
      history: [
        { role: 'user', content: 'Ingetin ya sabtu besok mau main padel, ingetin 1 jam sebelumnya' },
        { role: 'assistant', content: 'Jam berapa kamu mau aku ingetin?' },
      ],
      conversationState: { version: 1, at: '2026-11-30T02:40:00Z', actions: createIntent.actions,
        pendingQuestion: 'Jam berapa kamu mau aku ingetin?', successfulMutations: [], results: [] } });

    expect(createIdempotent).toHaveBeenCalledWith(user, expect.objectContaining({
      dueAt: '2026-12-05T16:00:00+07:00', leadMinutes: 60, body: undefined,
    }));
    expect(reply.text).toContain('Sabtu, 5 Des · 16.00');
  });

  it('corrects an update through the agent as well, and keeps the event duration', async () => {
    const updateIntent: Intent = { ...createIntent,
      actions: [{ entity: 'event', operation: 'update', explicitMutation: true }] };
    const client = { isConfigured: true, create: vi.fn()
      .mockResolvedValueOnce({ text: null, refusal: null, usage, toolCalls: [{ type: 'function_call', call_id: 'route',
        name: 'classify_intent', arguments: JSON.stringify(updateIntent) }] })
      .mockResolvedValueOnce({ text: null, usage, toolCalls: [{ type: 'function_call', call_id: 'find',
        name: 'search_items', arguments: JSON.stringify({ query: 'Padel', kind: 'event' }) }] })
      .mockResolvedValueOnce({ text: null, usage, toolCalls: [{ type: 'function_call', call_id: 'move',
        name: 'update_item', arguments: JSON.stringify({ id: ITEM_ID, due_weekday: 'saturday',
          due_at: '2026-12-04T16:00:00+07:00', ends_at: '2026-12-04T17:30:00+07:00' }) }] })
      .mockResolvedValueOnce({ text: 'Padel sudah dipindahkan.', toolCalls: [], usage }) };
    const search = vi.fn().mockResolvedValue(JSON.stringify({ ok: true, total: 1, items: [{
      id: ITEM_ID, kind: 'event', title: 'Padel', due_at: '2026-12-03T16:00:00+07:00' }] }));
    const update = vi.fn((_user: User, id: string, input: Record<string, unknown>) => Promise.resolve({
      id, kind: 'event', title: 'Padel', status: 'active', tags: [],
      dueAt: new Date(String(input.dueAt)), endsAt: new Date(String(input.endsAt)) } as unknown as Item));
    const items = { update, conflictsFor: vi.fn().mockResolvedValue([]) } as unknown as ItemsService;
    const agent = new AgentService(client as unknown as ResponsesClient, [
      { definition: { name: 'search_items', type: 'function', description: '', strict: true, parameters: {} }, run: search },
      new UpdateItemTool(items),
    ], { isConfigured: false } as MemoriesService, { getOrThrow: () => config } as unknown as ConfigService);

    await agent.respond({ user, preference: null, text: 'padel pindah ke Sabtu jam 4 sore', now: monday });

    expect(update).toHaveBeenCalledWith(user, ITEM_ID, expect.objectContaining({
      dueAt: '2026-12-05T16:00:00+07:00', endsAt: '2026-12-05T17:30:00+07:00',
    }));
  });
});

describe('alignToWeekday', () => {
  const tz = 'Asia/Jakarta';
  const due = (due_weekday: string | null, due_at: string, extra: Record<string, unknown> = {}) =>
    alignToWeekday({ due_weekday, due_at, ...extra }, monday, tz);

  it.each([
    ['one day early', 'saturday', '2026-12-04T16:00:00+07:00', '2026-12-05T16:00:00+07:00'],
    ['one day late', 'saturday', '2026-12-06T16:00:00+07:00', '2026-12-05T16:00:00+07:00'],
    ['in a later week, which is kept', 'saturday', '2026-12-11T16:00:00+07:00', '2026-12-12T16:00:00+07:00'],
    ['whose nearest match has passed', 'saturday', '2026-11-30T16:00:00+07:00', '2026-12-05T16:00:00+07:00'],
    ['today but already past', 'monday', '2026-12-01T09:00:00+07:00', '2026-12-07T09:00:00+07:00'],
    ['today and still ahead', 'monday', '2026-12-01T16:00:00+07:00', '2026-11-30T16:00:00+07:00'],
    ['across a new year', 'friday', '2026-12-31T20:00:00+07:00', '2027-01-01T20:00:00+07:00'],
    ['written in UTC, compared in local time', 'saturday', '2026-12-04T18:00:00Z', '2026-12-04T18:00:00Z'],
    ['without an offset', 'saturday', '2026-12-04T16:00:00', '2026-12-05T16:00:00'],
    ['without a clock', 'saturday', '2026-12-04', '2026-12-05'],
  ])('handles a date %s', (_case, weekday, value, expected) => {
    expect(due(weekday, value).due_at).toBe(expected);
  });

  it.each([
    ['the weekday already matches', 'saturday', '2026-12-05T16:00:00+07:00', {}],
    ['no weekday was named', null, '2026-12-04T16:00:00+07:00', {}],
    ['the weekday is unknown', 'sabtu', '2026-12-04T16:00:00+07:00', {}],
    ['the date is removed', 'saturday', 'none', {}],
    ['the item repeats', 'saturday', '2026-12-04T16:00:00+07:00', { recurrence: 'FREQ=WEEKLY;BYDAY=SA' }],
  ])('changes nothing when %s', (_case, weekday, value, extra) => {
    const args = { due_weekday: weekday, due_at: value, ...extra };
    expect(alignToWeekday(args, monday, tz)).toBe(args);
  });

  it('keeps today for an all-day event', () => {
    expect(due('monday', '2026-12-01T00:00:00+07:00', { all_day: true }).due_at).toBe('2026-11-30T00:00:00+07:00');
  });

  it('keeps the local clock when daylight saving changes between the dates', () => {
    expect(alignToWeekday({ due_weekday: 'sunday', due_at: '2026-10-31T09:00:00-04:00' },
      new Date('2026-10-26T12:00:00Z'), 'America/New_York').due_at).toBe('2026-11-01T09:00:00-05:00');
  });

  it('drops a body only when it just repeats the wrong date', () => {
    const body = (value: string) => due('saturday', '2026-12-04T16:00:00+07:00', { body: value }).body;
    expect(body('Jam 16.00, Sabtu, 4 Des 2026')).toBeNull();
    expect(body('Saturday, 4 December at 4 pm')).toBeNull();
    expect(body('jam 8, 14, 20')).toBe('jam 8, 14, 20');
    expect(body('Lapangan 4, bawa raket')).toBe('Lapangan 4, bawa raket');
    expect(body('Lokasi: GBK, 4 Des')).toBe('Lokasi: GBK, 4 Des');
  });
});

describe('calendar for the model', () => {
  it('lists dates with their weekday and explains "Sabtu besok"', () => {
    const content = turnMessage({ now: monday, timezone: 'Asia/Jakarta', text: 'halo' }).content;
    expect(content).toContain('Senin 2026-11-30 (hari ini); Selasa 2026-12-01 (besok); Rabu 2026-12-02');
    expect(content).toContain('Sabtu 2026-12-05; Minggu 2026-12-06');
    expect(content).toContain('Minggu 2026-12-13. Ambil tanggal');
    expect(content).toContain('"Sabtu besok"');
  });

  it('follows the user’s timezone and locale', () => {
    // Already Tuesday in Jakarta.
    const content = turnMessage({ now: new Date('2026-11-30T17:30:00Z'), timezone: 'Asia/Jakarta',
      locale: 'en-US', text: 'hi' }).content;
    expect(content).toContain('Calendar: Tuesday 2026-12-01 (today); Wednesday 2026-12-02 (tomorrow)');
  });
});

describe('tool schemas', () => {
  it.each([new CreateItemTool({} as ItemsService), new UpdateItemTool({} as ItemsService)])(
    'requires due_weekday, as strict mode needs ($definition.name)', ({ definition }) => {
      const parameters = definition.parameters as { required: string[]; properties: Record<string, unknown> };
      expect([...parameters.required].sort()).toEqual(Object.keys(parameters.properties).sort());
      expect(parameters.required).toContain('due_weekday');
    });
});
