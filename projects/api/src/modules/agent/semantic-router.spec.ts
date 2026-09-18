import { describe, expect, it, vi } from 'vitest';
import { acceptedIntent, allowedTools, classify, cohort, contextualReadIntent, divergenceOf, failedRouterReadFallback, scheduledCaptureIntent, type Intent } from './semantic-router.js';
import { groundedReply, permitsCall, replyIssues, type ToolEvidence } from './turn-evidence.js';
import type { AgentConfig } from '../../config/configuration.js';
import type { ResponsesClient } from './responses-client.js';
import type { ConfigService } from '@nestjs/config';
import type { MemoriesService } from '../memories/memories.service.js';
import type { User } from '../../database/entities/index.js';
import { AgentService } from './agent.service.js';

const config = { routerMode: 'enforce', routerPercent: 100, routerModel: 'test-router', degradedModel: 'test', complexModel: 'test', routerTimeoutMs: 100, maxOutputTokens: 4096 } as AgentConfig;
const usage = { inputTokens: 10, outputTokens: 5, cachedTokens: 0, reasoningTokens: 0 };
const intent = (entity: Intent['actions'][number]['entity'] = 'memory', operation: Intent['actions'][number]['operation'] = 'create'): Intent => ({
  scope: 'in_scope', confidence: 0.96, needsClarification: false, conversation: 'none', effort: 'simple', needsMemory: false, hasOutOfScopePart: false,
  allResults: false, requestedLimit: null, actions: [{ entity, operation, explicitMutation: !['read', 'download', 'explain'].includes(operation) }],
});
const classification = (value: unknown) => ({ text: null, refusal: null, usage,
  toolCalls: [{ type: 'function_call', call_id: 'route', name: 'classify_intent', arguments: JSON.stringify(value) }] });
const evidence = (name: string, result: Record<string, unknown>, args = {}): ToolEvidence => ({ name, result, args });

describe('semantic routing contract', () => {
  it('fails closed on malformed, low-confidence, unauthorized or uncertain mutations', () => {
    for (const value of [{}, { ...intent(), confidence: 0.7 }, { ...intent(), needsClarification: true },
      { ...intent(), actions: [{ entity: 'memory', operation: 'create', explicitMutation: false }] }]) {
      expect(acceptedIntent(value).scope).toBe('unclear');
    }
  });
  it('searches before clarifying a safe read-only lookup', () => {
    const lookup = acceptedIntent({ ...intent('event', 'read'), needsClarification: true });
    expect(lookup).toMatchObject({ scope: 'in_scope', needsClarification: false });
    expect([...allowedTools(lookup)]).toEqual(['search_items', 'get_agenda']);
  });
  it('treats a meeting with a start and end as an event capture', () => {
    const classified = scheduledCaptureIntent(
      intent('reminder', 'create'),
      'Sabtu saya ada meeting offline jam 1 siang sampai jam 5',
    );
    expect(classified.actions).toEqual([
      { entity: 'event', operation: 'create', explicitMutation: true },
    ]);
    expect(scheduledCaptureIntent(intent('reminder', 'create'), 'ingetin meeting besok jam 7').actions[0].entity)
      .toBe('reminder');
  });
  it('continues a read when the user identifies it by description', () => {
    const continued = contextualReadIntent(
      acceptedIntent({}),
      'yang bareng anak kantor',
      { version: 1, at: new Date().toISOString(), actions: [
        { entity: 'event', operation: 'read', explicitMutation: false },
      ], results: [], pendingQuestion: null },
    );
    expect(continued).toMatchObject({ scope: 'in_scope', needsClarification: false });
    expect(continued.actions).toEqual([
      { entity: 'event', operation: 'read', explicitMutation: false },
    ]);
  });
  it('requires stronger evidence for rejection and rejects contradictory classification', () => {
    expect(acceptedIntent({ ...intent(), scope: 'out_of_scope', confidence: 0.89, actions: [] }).scope).toBe('unclear');
    expect(acceptedIntent({ ...intent(), scope: 'out_of_scope' }).scope).toBe('unclear');
    expect(acceptedIntent({ ...intent(), scope: 'out_of_scope', actions: [] }).scope).toBe('out_of_scope');
  });
  it('preserves permitted casual conversation without authorizing tools', () => {
    const casual = acceptedIntent({
      ...intent(),
      scope: 'out_of_scope',
      actions: [],
      conversation: 'casual',
    });
    expect(casual).toMatchObject({ scope: 'out_of_scope', conversation: 'casual' });
    expect([...allowedTools(casual)]).toEqual([]);
  });
  it('permits lookup prerequisites but not unrelated mutations', () => {
    expect([...allowedTools(intent('task', 'delete'))]).toEqual(['search_items', 'get_agenda', 'delete_item']);
    expect(allowedTools(intent('task', 'read')).has('delete_item')).toBe(false);
    expect(permitsCall(intent('task', 'create'), 'create_item', { kind: 'reminder' }, [])).toBe(false);
  });
  it('routes document transformations through file lookup and the PDF job tool', () => {
    const pdfIntent = intent('document', 'transform');
    expect([...allowedTools(pdfIntent)]).toEqual(['search_files', 'create_document_job']);
    const found = [evidence('search_files', { ok: true, files: [{ id: 'file-1' }, { id: 'file-2' }] })];
    expect(permitsCall(pdfIntent, 'create_document_job', { input_ids: ['file-1', 'file-2'] }, found)).toBe(true);
    expect(permitsCall(pdfIntent, 'create_document_job', { input_ids: ['file-1', 'other-user-file'] }, found)).toBe(false);
  });
  it('requires a fresh result of the right kind before changing an ID', () => {
    const read = [evidence('search_items', { ok: true, items: [{ id: '1', kind: 'task' }, { id: '2', kind: 'event' }] })];
    expect(permitsCall(intent('task', 'delete'), 'delete_item', { id: '1' }, [])).toBe(false);
    expect(permitsCall(intent('task', 'delete'), 'delete_item', { id: '1' }, read)).toBe(true);
    expect(permitsCall(intent('task', 'delete'), 'delete_item', { id: '2' }, read)).toBe(false);
  });
  it('names how the two routers disagree, so the canary has something to read', () => {
    const rejected = { intent: acceptedIntent({ ...intent(), scope: 'out_of_scope', actions: [] }), failed: false };
    const accepted = { intent: intent(), failed: false };
    const asking = { intent: acceptedIntent({}), failed: false };
    expect(divergenceOf(accepted, true)).toBe('legacy_false_refusal');
    expect(divergenceOf(accepted, false)).toBe('agree_accept');
    expect(divergenceOf(rejected, true)).toBe('agree_reject');
    expect(divergenceOf(rejected, false)).toBe('router_rejects');
    expect(divergenceOf(asking, true)).toBe('router_clarifies');
    expect(divergenceOf({ ...accepted, failed: true }, false)).toBe('router_failed');
  });
  it('has stable zero/full rollout and explicit user targeting', () => {
    expect(cohort('a', { ...config, routerPercent: 0 })).toBe(false);
    expect(cohort('a', config)).toBe(true);
    expect(cohort('a', { ...config, routerUsers: ['b'] })).toBe(false);
    expect(cohort('a', { ...config, routerPercent: 25 })).toBe(cohort('a', { ...config, routerPercent: 25 }));
  });
  it('discards prose/refusals/multiple tool calls and cancels timeout', async () => {
    for (const response of [{ text: 'saved', toolCalls: [], usage },
      { ...classification(intent()), refusal: 'no' },
      { ...classification(intent()), toolCalls: [...classification(intent()).toolCalls, ...classification(intent()).toolCalls] }]) {
      const client = { create: vi.fn().mockResolvedValue(response) } as unknown as ResponsesClient;
      expect((await classify(client, config, { userId: '1', text: 'data' })).failed).toBe(true);
    }
    let signal: AbortSignal | undefined;
    const client = { create: vi.fn((request) => { signal = request.signal; return new Promise(() => {}); }) } as unknown as ResponsesClient;
    expect((await classify(client, config, { userId: '1', text: 'data' })).failed).toBe(true);
    expect(signal?.aborted).toBe(true);
  });
  it('recovers a stored meeting-link lookup as read-only when the router fails', () => {
    const recovered = failedRouterReadFallback('Link meeting besok mana?');
    expect(recovered?.scope).toBe('in_scope');
    expect(recovered?.actions).toEqual([
      { entity: 'reminder', operation: 'read', explicitMutation: false },
      { entity: 'event', operation: 'read', explicitMutation: false },
      { entity: 'file', operation: 'read', explicitMutation: false },
    ]);
    expect([...allowedTools(recovered!)]).toEqual(['search_items', 'get_agenda', 'search_files']);
    expect(failedRouterReadFallback('Simpan link meeting ini')).toBeUndefined();
  });
});

describe('grounded response', () => {
  it('keeps the actionable storage-full response for PDF generation', () => {
    const pdfIntent = intent('document', 'transform');
    const result = [evidence('create_document_job', { ok: false, code: 'storage_full' })];
    expect(groundedReply(pdfIntent, result, 'Gagal', false)).toContain('Hapus file');
    expect(groundedReply(pdfIntent, result, 'Failed', true)).toContain('Delete files');
  });
  it('does not repeat generated success after failure or no mutation', () => {
    expect(groundedReply(intent(), [evidence('save_memory', { ok: false })], 'Sudah disimpan!', false)).not.toContain('Sudah disimpan');
    expect(groundedReply(intent(), [evidence('search_memory', { ok: true, memories: [] })], 'Sudah disimpan!', false)).toContain('Belum ada yang aku ubah');
  });
  it('uses actual stored values and reports partial failures', () => {
    const text = groundedReply(intent(), [evidence('save_memory', { ok: true, title: 'Vendor B', kind: 'note' }), evidence('save_memory', { ok: false })], 'Semua berhasil: Vendor A', false);
    expect(text).toContain('Vendor B');
    expect(text).not.toContain('Vendor A');
    expect(text).toContain('langkah lain yang gagal');
  });
  it('keeps the persona reply when every change succeeded and is named', () => {
    const saved = [evidence('create_item', { ok: true, title: 'Main minisoccer', kind: 'reminder', due_at: '2026-09-16T21:00:00+07:00' })];
    const proposed = 'Siap! Pengingat main minisoccer udah aku pasang buat besok jam 9 malam ⚽';
    expect(groundedReply(intent('reminder', 'create'), saved, proposed, false)).toBe(proposed);
    const receipt = groundedReply(intent('reminder', 'create'), saved, 'Siap, sudah!', false);
    expect(receipt).toContain('“Main minisoccer” sudah aku simpan untuk');
    expect(receipt).not.toContain('·');
  });
  it('rejects a reminder creation reply that talks as if no unfinished item exists', () => {
    const created = [evidence('create_item', {
      ok: true, title: 'Akte Kelahiran', kind: 'reminder', due_at: '2026-09-17T12:00:00+07:00',
    })];
    const issues = replyIssues(intent('reminder', 'create'), created,
      'Akte Kelahiran: selesai. Tidak ada item yang belum selesai.');
    expect(issues).toContain('It does not say that “Akte Kelahiran” was saved as a reminder.');
    expect(issues).toContain('It contradicts the item that was just created by saying no unfinished item exists.');
  });
  it('renders all eight records and ignores a fabricated total in model prose', () => {
    const i = { ...intent('reminder', 'read'), allResults: true };
    const data = [evidence('search_items', { ok: true, total: 8, next_offset: null, items: Array.from({ length: 8 }, (_, n) => ({ id: String(n), title: `Reminder ${n}` })) })];
    const text = groundedReply(i, data, 'Ada 7 saja, lainnya belum tersimpan', false);
    expect(text).toContain('Ketemu 8 yang cocok');
    expect(text).toContain('Reminder 7');
    expect(text).not.toContain('belum tersimpan');
    expect(groundedReply({ ...i, allResults: false }, data, '', false)).toContain('7 dari 8');
  });
  it('requires the stored URL when the user asks for a link', () => {
    const read = { ...intent('reminder', 'read'), actions: [
      { entity: 'reminder', operation: 'read', explicitMutation: false },
      { entity: 'file', operation: 'read', explicitMutation: false },
    ] } satisfies Intent;
    const data = [evidence('search_items', { ok: true,
      items: [{ id: '1', title: 'Meet', body: 'https://meet.jit.si/nvpmeet' }] })];
    expect(replyIssues(read, data, 'Pengingat Meet besok jam 7 malam.', 'Link meeting besok mana?'))
      .toContain('It omits the stored URL the user asked for.');
    expect(replyIssues(read, data, 'Meet: https://meet.jit.si/nvpmeet', 'Link meeting besok mana?')).toEqual([]);
    expect(groundedReply(read, data, '', false)).toContain('https://meet.jit.si/nvpmeet');
  });
});

describe('semantic agent integration', () => {
  const user = { id: 'user', locale: 'id-ID', timezone: 'Asia/Jakarta', plan: 'free' } as User;
  function build(i: Intent, modelCalls: unknown[], mode: AgentConfig['routerMode'] = 'enforce') {
    const client = { isConfigured: true, create: vi.fn().mockResolvedValueOnce(classification(i)) };
    for (const response of modelCalls) client.create.mockResolvedValueOnce(response);
    const save = vi.fn().mockResolvedValue('{"ok":true,"title":"Nomor referensi","kind":"note"}');
    const agent = new AgentService(client as unknown as ResponsesClient,
      [{ definition: { name: 'save_memory', type: 'function', description: '', strict: true, parameters: {} }, run: save }],
      { isConfigured: false } as MemoriesService,
      { getOrThrow: () => ({ ...config, routerMode: mode }) } as unknown as ConfigService);
    return { agent, client, save };
  }
  it('routes unseen wording, counts classifier usage, and persists evidence state', async () => {
    const { agent, client, save } = build(intent(), [
      { text: null, toolCalls: [{ name: 'save_memory', call_id: 'save', type: 'function_call', arguments: '{"content":"REF-123"}' }], usage },
      { text: 'Sudah disimpan', toolCalls: [], usage },
    ]);
    const reply = await agent.respond({ user, preference: null, text: 'titip ini biar gampang dicari lagi: REF-123' });
    expect(save).toHaveBeenCalledTimes(1);
    // classifier, tool round, final draft, rewrite of a draft that did not name the item
    expect(client.create).toHaveBeenCalledTimes(4);
    expect(reply.usage.inputTokens).toBe(30);
    expect(reply.text).toContain('Nomor referensi');
    expect(reply.conversationState?.actions).toEqual(intent().actions);
  });
  it('searches stored items instead of asking for the link again when routing fails', async () => {
    const client = { isConfigured: true, create: vi.fn()
      .mockResolvedValueOnce(classification({}))
      .mockResolvedValueOnce({ text: null, toolCalls: [{ type: 'function_call', call_id: 'find', name: 'search_items',
        arguments: '{"query":"Meet","kind":"reminder","status":null,"offset":0}' }], usage })
      .mockResolvedValueOnce({ text: 'Link Meet besok: https://meet.jit.si/nvpmeet', toolCalls: [], usage }) };
    const search = vi.fn().mockResolvedValue(JSON.stringify({ ok: true, total: 1, items: [
      { id: 'item-1', kind: 'reminder', title: 'Meet', body: 'https://meet.jit.si/nvpmeet' },
    ] }));
    const agent = new AgentService(client as unknown as ResponsesClient,
      [{ definition: { name: 'search_items', type: 'function', description: '', strict: true, parameters: {} }, run: search }],
      { isConfigured: false } as MemoriesService,
      { getOrThrow: () => config } as unknown as ConfigService);

    const reply = await agent.respond({ user, preference: null, text: 'Link meeting besok mana?' });

    expect(search).toHaveBeenCalledTimes(1);
    expect(client.create.mock.calls[1][0].toolChoice).toBe('required');
    expect(reply.text).toContain('https://meet.jit.si/nvpmeet');
    expect(reply.text).not.toContain('kirim ulang');
  });
  it('does not execute an unadvertised write on a read intent', async () => {
    const { agent, save } = build(intent('memory', 'read'), [
      { text: null, toolCalls: [{ name: 'save_memory', call_id: 'bad', type: 'function_call', arguments: '{}' }], usage },
      { text: 'Sudah disimpan', toolCalls: [], usage },
    ]);
    const reply = await agent.respond({ user, preference: null, text: 'lihat data tadi' });
    expect(save).not.toHaveBeenCalled();
    expect(reply.text).toContain('belum berhasil');
  });
  it('classifies a new topic even after a pending product question', async () => {
    const { agent, save, client } = build({ ...intent(), scope: 'out_of_scope', actions: [] }, []);
    const reply = await agent.respond({ user, preference: null, text: 'mau curhat dong', history: [{ role: 'assistant', content: 'Jam berapa pengingatnya?' }] });
    expect(reply.text).toContain('di luar cakupanku');
    expect(client.create).toHaveBeenCalledTimes(2);
    expect(save).not.toHaveBeenCalled();
  });
  it.each([
    ['safety_risk', 'layanan darurat'],
    ['greeting', 'Aku bantu mengelola'],
    ['acknowledgement', 'Oke.'],
  ] as const)('answers a %s turn from the router, not keywords', async (conversation, expected) => {
    const { agent, client, save } = build({ ...intent(), scope: 'out_of_scope', confidence: 0.5, actions: [], conversation }, []);
    const reply = await agent.respond({ user, preference: null, text: 'pesan apa saja' });
    // The composed reply is unavailable in this mock, so the fixed fallback shows.
    expect(reply.text).toContain(expected);
    expect(client.create).toHaveBeenCalledTimes(2);
    expect(client.create.mock.calls[1][0].tools).toEqual([]);
    expect(save).not.toHaveBeenCalled();
  });
  it('lets the router, not a keyword gate, accept "oke" as a confirmation', async () => {
    const { agent, client, save } = build(intent(), [
      { text: null, toolCalls: [{ name: 'save_memory', call_id: 'save', type: 'function_call', arguments: '{"content":"x"}' }], usage },
      { text: 'Siap, Nomor referensi udah aku simpan ya!', toolCalls: [], usage },
    ]);
    const reply = await agent.respond({ user, preference: null, text: 'oke', history: [{ role: 'assistant', content: 'Mau aku simpan?' }] });
    expect(save).toHaveBeenCalledTimes(1);
    expect(client.create).toHaveBeenCalledTimes(3);
    expect(reply.text).toBe('Siap, Nomor referensi udah aku simpan ya!');
  });
  it.each(['Oke', 'Sip, makasih'])('treats %s after a completed reply as closure before routing', async (text) => {
    const { agent, client, save } = build(intent('reminder', 'create'), []);
    const reply = await agent.respond({ user, preference: null, text,
      history: [{ role: 'assistant', content: 'Pengingat Akte Kelahiran sudah dibuat untuk besok jam 12.' }] });
    expect(reply).toMatchObject({ text: 'Oke.', model: 'deterministic', toolCalls: 0 });
    expect(client.create).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
  });
  it('rewrites a persona reply that misses what changed instead of swapping in a template', async () => {
    const { agent, client } = build(intent(), [
      { text: null, toolCalls: [{ name: 'save_memory', call_id: 'save', type: 'function_call', arguments: '{"content":"REF-123"}' }], usage },
      { text: 'Beres!', toolCalls: [], usage },
      { text: 'Beres, Nomor referensi udah aman aku simpan 👍', toolCalls: [], usage },
    ]);
    const reply = await agent.respond({ user, preference: null, text: 'simpen ini: REF-123' });
    expect(reply.text).toBe('Beres, Nomor referensi udah aman aku simpan 👍');
    expect(client.create.mock.calls[3][0].input.at(-1).content).toContain('Verified outcome');
  });
  it('lets the persona model write a greeting', async () => {
    const { agent } = build({ ...intent(), scope: 'out_of_scope', actions: [], conversation: 'greeting' },
      [{ text: 'Hey Mujay! Mau aku bantu catat atau ingetin sesuatu?', toolCalls: [], usage }]);
    const reply = await agent.respond({ user, preference: null, text: 'hai' });
    expect(reply.text).toBe('Hey Mujay! Mau aku bantu catat atau ingetin sesuatu?');
  });
  it('observes semantic decisions without executing them in shadow mode', async () => {
    const { agent, save } = build(intent(), [], 'shadow');
    const reply = await agent.respond({ user, preference: null, text: 'titip ini: REF-123' });
    expect(reply.text).toContain('di luar yang aku kerjakan');
    expect(reply.usage.inputTokens).toBe(10);
    expect(save).not.toHaveBeenCalled();
  });
});
