import type { ConfigService } from '@nestjs/config';
import type { User, Item } from '../../database/entities/index.js';
import type { ItemsService } from '../items/items.service.js';
import type { MemoriesService } from '../memories/memories.service.js';
import type { ResponsesClient } from './responses-client.js';
import { AgentService } from './agent.service.js';
import { SearchItemsTool } from './tools/item-tools.js';

// Contract tests with scripted model responses. Live language evaluation is
// covered separately by semantic-router-cases.mjs.
describe('AI-directed lookup from stale create state', () => {
  const user = { id: 'user', locale: 'id-ID', timezone: 'Asia/Jakarta' } as User;
  const now = new Date('2026-09-20T08:27:00Z');
  const history = [
    { role: 'user' as const, content: 'Bayar kartu kredit kapan?' },
    { role: 'assistant' as const, content: 'Tanggal pengingatnya kapan? Tolong kasih tanggal dan jamnya.' },
  ];
  const stale = { version: 1 as const, at: now.toISOString(),
    actions: [{ entity: 'reminder' as const, operation: 'create' as const, explicitMutation: true }],
    pendingQuestion: history[1].content, results: [] };
  const usage = { inputTokens: 10, outputTokens: 5, cachedTokens: 0, reasoningTokens: 0 };
  const response = (name?: string, args?: unknown, text: string | null = null) => ({
    text, refusal: null, usage, toolCalls: name
      ? [{ type: 'function_call', call_id: name, name, arguments: JSON.stringify(args) }] : [],
  });
  const read = {
    scope: 'in_scope', confidence: 0.96, needsClarification: false,
    conversation: 'none', effort: 'simple', needsMemory: false,
    hasOutOfScopePart: false, allResults: false, readMode: 'detail', requestedLimit: null,
    dueAfter: null, dueBefore: null, timePreset: 'none', mutationDatePreset: 'none',
    actions: [{ entity: 'reminder', operation: 'read', explicitMutation: false }],
  };

  it.each([
    ['Bayar kartu kredit kapan?', 'Bayar kartu kredit'],
    ['tagihan air jatuh temponya hari apa ya', 'Bayar air'],
    ['When is my insurance renewal due?', 'Renew insurance'],
  ])('executes the model-selected search: %s', async (text, title) => {
    const list = vi.fn().mockResolvedValue([[{
      id: 'item', title, kind: 'reminder', status: 'active',
      dueAt: new Date('2026-09-23T01:30:00Z'), createdAt: now,
    } as Item], 1]);
    const args = { query: title, kind: 'reminder', status: null, due_after: null, due_before: null, offset: 0 };
    const answer = title + ' — 23 September 2026 pukul 08.30 WIB.';
    const client = { isConfigured: true, create: vi.fn()
      .mockResolvedValueOnce(response('classify_intent', read))
      .mockResolvedValueOnce(response('search_items', args))
      .mockResolvedValueOnce(response(undefined, undefined, answer)) };
    const create = vi.fn();
    const agent = new AgentService(client as unknown as ResponsesClient, [
      new SearchItemsTool({ list } as unknown as ItemsService),
      { definition: { name: 'create_item', type: 'function', strict: true, description: '', parameters: {} }, run: create },
    ], { isConfigured: false } as MemoriesService,
    { getOrThrow: () => ({ routerMode: 'enforce', routerPercent: 100,
      routerModel: 'test', degradedModel: 'test', complexModel: 'test', maxOutputTokens: 4096 }) } as unknown as ConfigService);
    const reply = await agent.respond({ user, preference: null, now, text, history, conversationState: stale });
    expect(reply.text).toBe(answer);
    expect(reply.toolCalls).toBe(1);
    expect(reply.conversationState?.actions).toEqual(read.actions);
    expect(list).toHaveBeenCalledWith(user.id, expect.objectContaining({ q: title, dueAfter: undefined, dueBefore: undefined }));
    const calls = client.create.mock.calls as unknown as [{ input: unknown; tools: { name: string }[]; toolChoice?: string }][];
    expect(JSON.stringify(calls[0][0].input)).toContain(text);
    expect(JSON.stringify(calls[0][0].input)).toContain('create');
    expect(calls[1][0].toolChoice).toBe('required');
    expect(JSON.stringify(calls[1][0].input)).not.toContain('<ulang>');
    expect(JSON.stringify(calls[1][0].input)).not.toContain('<repeat>');
    expect(calls[1][0].tools.map((tool) => tool.name)).toEqual(['search_items']);
    expect(create).not.toHaveBeenCalled();
  });
});
