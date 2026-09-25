import { describe, expect, it, vi } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { AgentConfig } from '../../config/configuration.js';
import type { User } from '../../database/entities/index.js';
import type { ItemsService } from '../items/items.service.js';
import type { MemoriesService } from '../memories/memories.service.js';
import { AgentService } from './agent.service.js';
import type { ResponsesClient, ResponseResult } from './responses-client.js';
import { unclearIntent, type Intent } from './semantic-router.js';
import { CreateItemTool } from './tools/create-item.tool.js';

const user = { id: 'user-1', locale: 'id-ID', timezone: 'Asia/Jakarta', plan: 'free' } as User;
const now = new Date('2026-09-23T01:47:10Z');
const config = {
  routerMode: 'enforce', routerPercent: 100, routerModel: 'test',
  degradedModel: 'test', complexModel: 'test', maxOutputTokens: 4096,
} as AgentConfig;
const intent: Intent = {
  ...unclearIntent(), scope: 'in_scope', confidence: 1, needsClarification: false,
  actions: [{ entity: 'event', operation: 'create', explicitMutation: true }],
};
const usage = { inputTokens: 0, outputTokens: 0, cachedTokens: 0, reasoningTokens: 0 };
const reply = (text: string): ResponseResult => ({ text, toolCalls: [], refusal: null, usage });
const call = (name: string, args: unknown): ResponseResult => ({
  text: null, refusal: null, usage,
  toolCalls: [{ name, type: 'function_call', call_id: name, arguments: JSON.stringify(args) }],
});

function setup(responses: ResponseResult[]) {
  const client = { isConfigured: true, create: vi.fn() };
  responses.forEach((response) => client.create.mockResolvedValueOnce(response));
  const items = {
    createIdempotent: vi.fn().mockResolvedValue({ created: true, item: {
      id: 'meeting-1', kind: 'event', title: 'Meeting sama client',
      dueAt: new Date('2026-09-24T03:00:00Z'),
      endsAt: new Date('2026-09-24T04:00:00Z'),
    } }),
    findScheduleConflicts: vi.fn().mockResolvedValue([]),
    conflictsFor: vi.fn().mockResolvedValue([]),
  };
  const tool = new CreateItemTool(items as unknown as ItemsService);
  const agent = new AgentService(
    client as unknown as ResponsesClient, [tool],
    { isConfigured: false } as MemoriesService,
    { getOrThrow: () => config } as unknown as ConfigService,
  );
  return { agent, client, items };
}

describe('event schedule clarification', () => {
  it.each([false, true])('asks for the missing start and saves the original meeting after a clock answer (router fails on follow-up: %s)', async (routerFails) => {
    const { agent, client, items } = setup([
      // Even if the router misses the ambiguity, the tool must ask safely.
      call('classify_intent', intent),
      call('create_item', { kind: 'event', title: 'Meeting sama client', due_at: null }),
      routerFails ? reply('') : call('classify_intent', intent),
      call('create_item', {
        kind: 'event', title: 'Meeting sama client', due_at: '2026-09-24T10:00:00+07:00',
      }),
      reply('Acara Meeting sama client sudah aku simpan untuk besok jam 10 pagi.'),
    ]);
    const first = await agent.respond({ user, preference: null, now, text: 'ada meeting sama client besok' });

    expect(first.text).toBe('Acaranya mulai kapan?');
    expect(first.conversationState?.pendingQuestion).toBe(first.text);
    expect(first.conversationState?.successfulMutations).toEqual([]);
    expect(items.createIdempotent).not.toHaveBeenCalled();
    expect(client.create).toHaveBeenCalledTimes(2);

    const second = await agent.respond({
      user, preference: null, now, text: 'jam 10 pagi',
      conversationState: first.conversationState,
      history: [
        { role: 'user', content: 'ada meeting sama client besok' },
        { role: 'assistant', content: first.text },
      ],
    });
    expect(items.createIdempotent).toHaveBeenCalledExactlyOnceWith(user, expect.objectContaining({
      title: 'Meeting sama client', dueAt: '2026-09-24T10:00:00+07:00',
    }));
    expect(second.text).toContain('Meeting sama client');
    expect(second.conversationState?.successfulMutations).toEqual(['create_item']);
    expect(second.conversationState?.pendingQuestion).toBeNull();
  });

  it('asks only for the time when the router recognises the missing detail', async () => {
    const question = 'Meeting sama client besok jam berapa?';
    const { agent, items } = setup([
      call('classify_intent', { ...intent, needsClarification: true }),
      reply(question),
    ]);
    const result = await agent.respond({ user, preference: null, now, text: 'ada meeting sama client besok' });
    expect(result.text).toBe(question);
    expect(result.conversationState?.pendingQuestion).toBe(question);
    expect(result.toolCalls).toBe(0);
    expect(items.createIdempotent).not.toHaveBeenCalled();
  });

  it('preserves a valid clarification rewrite after a tool failure without a clarification code', async () => {
    const question = 'Meeting sama client besok jam berapa?';
    const { agent, items, client } = setup([
      call('classify_intent', intent),
      call('create_item', { kind: 'event', title: 'Meeting sama client', due_at: 'invalid' }),
      reply(question),
      reply(question),
    ]);
    items.createIdempotent.mockRejectedValueOnce(new BadRequestException('Waktu mulai acara wajib diisi.'));
    const result = await agent.respond({ user, preference: null, now, text: 'ada meeting sama client besok' });
    expect(result.text).toBe(question);
    expect(result.conversationState?.pendingQuestion).toBe(question);
    expect(result.conversationState?.successfulMutations).toEqual([]);
    expect(client.create).toHaveBeenCalledTimes(4);
  });

  it.each([
    ['Meeting sama client besok jam berapa?', 'Meeting sama client besok jam berapa?'],
    ['Acara Meeting sama client sudah aku catat.', 'Acaranya mulai kapan?'],
  ])('rewrites a false save claim during clarification, with an event-specific fallback', async (rewrite, expected) => {
    const { agent, items } = setup([
      call('classify_intent', { ...intent, needsClarification: true }),
      reply('Meeting sama client besok udah aku catat, tapi aku perlu tahu jam berapa. Bisa kasih tahu?'),
      reply(rewrite),
    ]);
    const result = await agent.respond({ user, preference: null, now, text: 'ada meeting sama client besok' });
    expect(result.text).toBe(expected);
    expect(result.conversationState?.pendingQuestion).toBe(expected);
    expect(result.conversationState?.successfulMutations).toEqual([]);
    expect(items.createIdempotent).not.toHaveBeenCalled();
  });
});
