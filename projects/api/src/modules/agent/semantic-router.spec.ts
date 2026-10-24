import { describe, expect, it, vi } from 'vitest';
import { acceptedIntent, allowedTools, classify, cohort, divergenceOf, isExternalMarketPriceQuestion, isInvestmentAdviceQuestion, isolatedMutationDatePreset, ROUTER_INSTRUCTIONS, ROUTER_VERSION, situationFor, unclearIntent, withImperativeCapture, type Intent } from './semantic-router.js';
import { groundedReply, outcomeLedger, permitsCall, replyIssues, unverifiedSuccess, type ToolEvidence } from './turn-evidence.js';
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
  allResults: false, readMode: operation === 'read' ? 'list' : 'none', requestedLimit: null,
  dueAfter: null, dueBefore: null, timePreset: 'none', mutationDatePreset: 'none',
  actions: [{ entity, operation, explicitMutation: !['read', 'download', 'explain'].includes(operation) }],
});
const classification = (value: unknown) => ({ text: null, refusal: null, usage,
  toolCalls: [{ type: 'function_call', call_id: 'route', name: 'classify_intent', arguments: JSON.stringify(value) }] });
const pendingClassification = (decision: string) => ({ text: null, refusal: null, usage,
  toolCalls: [{ type: 'function_call', call_id: 'pending', name: 'classify_pending_confirmation', arguments: JSON.stringify({ decision }) }] });
const mutationDateClassification = (preset: Intent['mutationDatePreset']) => ({ text: null, refusal: null, usage,
  toolCalls: [{ type: 'function_call', call_id: 'date', name: 'classify_mutation_date', arguments: JSON.stringify({ preset }) }] });
const evidence = (name: string, result: Record<string, unknown>, args = {}): ToolEvidence => ({ name, result, args });

describe('semantic routing contract', () => {
  it.each([
    'mending beli bitcoin sekarang gak?',
    'apakah saham BCA bagus untuk dibeli?',
    'should I sell my BTC now?',
  ])('rejects investment advice without suggesting a price alert: %s', async (message) => {
    expect(isInvestmentAdviceQuestion(message)).toBe(true);
    const client = { create: vi.fn() } as unknown as ResponsesClient;
    const result = await classify(client, config, { userId: 'user', text: message });
    expect(result.intent).toMatchObject({ scope: 'out_of_scope', actions: [], needsClarification: false });
    expect(client.create).not.toHaveBeenCalled();
  });
  it.each([
    'beli bitcoin 50 ribu tadi pagi',
    'catat pembelian bitcoin Rp50.000 kemarin',
    'ingatkan cek Bitcoin besok jam 9',
  ])('keeps transaction and time-based reminder requests in scope: %s', (message) => {
    expect(isInvestmentAdviceQuestion(message)).toBe(false);
  });
  it('declines the screenshot request in one response without model advice', async () => {
    const client = { isConfigured: true, create: vi.fn() };
    const agent = new AgentService(client as unknown as ResponsesClient, [],
      { isConfigured: false } as MemoriesService,
      { getOrThrow: () => config } as unknown as ConfigService);
    const reply = await agent.respond({ user: { id: 'user', locale: 'id-ID', timezone: 'Asia/Jakarta' } as User,
      preference: null, text: 'mending beli bitcoin sekarang gak?' });
    expect(reply.text).toContain('di luar cakupanku');
    expect(reply.text).not.toMatch(/alert harga|peluang|volatil|wallet/iu);
    expect(client.create).not.toHaveBeenCalled();
  });
  it.each([
    'harga BCA sekarang berapa?',
    'harga bbca sekarang',
    'harga saham BBCA di IDX (pasar saham)',
  ])('treats a current market quote as out of scope without clarification: %s', async (message) => {
    expect(isExternalMarketPriceQuestion(message)).toBe(true);
    const client = { create: vi.fn() } as unknown as ResponsesClient;
    const result = await classify(client, config, { userId: 'user', text: message });
    expect(result.intent).toMatchObject({ scope: 'out_of_scope', actions: [], needsClarification: false });
    expect(client.create).not.toHaveBeenCalled();
  });
  it.each([
    'catat beli saham BCA Rp100.000',
    'ingatkan cek harga saham BCA besok jam 9',
    'berapa pengeluaran BCA saya hari ini?',
    'harga saham BCA yang aku beli kemarin berapa?',
  ])('preserves product work involving a stock or bank name: %s', (message) => {
    expect(isExternalMarketPriceQuestion(message)).toBe(false);
  });
  it('responds to a market quote without following a previous clarification loop', async () => {
    const client = { isConfigured: true, create: vi.fn() };
    const agent = new AgentService(client as unknown as ResponsesClient, [],
      { isConfigured: false } as MemoriesService,
      { getOrThrow: () => config } as unknown as ConfigService);
    const reply = await agent.respond({ user: { id: 'user', locale: 'id-ID', timezone: 'Asia/Jakarta' } as User,
      preference: null, text: 'harga saham BBCA di IDX (pasar saham)',
      conversationState: { version: 1, at: new Date().toISOString(), actions: [],
        pendingQuestion: 'Harga BCA yang mana?', results: [] } });
    expect(reply.text).toContain('di luar cakupanku');
    expect(reply.text).not.toMatch(/yang mana|cara cek|pilih satu/iu);
    expect(client.create).not.toHaveBeenCalled();
  });
  it('authorizes one searched file deletion per explicit file/delete action', () => {
    const deletion = intent('file', 'delete');
    const id = '11111111-1111-4111-8111-111111111111';
    const found = evidence('search_files', { ok: true, files: [{ id, filename: 'gang masjid 48.mp3' }] });
    expect(allowedTools(deletion).has('delete_file')).toBe(true);
    expect(permitsCall(deletion, 'delete_file', { id }, [])).toBe(false);
    expect(permitsCall(deletion, 'delete_file', { id }, [found])).toBe(true);
    expect(permitsCall(deletion, 'delete_file', { id }, [found, evidence('delete_file', { ok: true, id }, { id })])).toBe(false);
  });
  it('routes starting existing work as a task update rather than task creation', () => {
    expect(ROUTER_VERSION).toContain('event-schedule-clarification');
    expect(ROUTER_VERSION.length).toBeLessThanOrEqual(64);
    expect(ROUTER_INSTRUCTIONS).toContain('"mulai kerjain X"');
    expect(ROUTER_INSTRUCTIONS).toContain('are task/update with explicitMutation=true');
    expect(ROUTER_INSTRUCTIONS).toContain('update its status to in_progress');
    expect(ROUTER_INSTRUCTIONS).toContain('the word "mulai/start" is never evidence of creation');
    expect(ROUTER_INSTRUCTIONS).toContain('"ubah ke belum mulai"');
    expect(ROUTER_INSTRUCTIONS).toContain('"eh saya belum mulai X"');
    expect(ROUTER_INSTRUCTIONS).toContain('do not need another confirmation');
    expect(ROUTER_INSTRUCTIONS).toContain('Cancellation words do not erase an explicit mutation');
    expect(ROUTER_INSTRUCTIONS).toContain('continues task/update with explicitMutation=true');
    expect(ROUTER_INSTRUCTIONS).toContain('"X udah kelar"');
    expect(ROUTER_INSTRUCTIONS).toContain('are task/complete with explicitMutation=true');
    expect(ROUTER_INSTRUCTIONS).toContain('call complete_item so completed_at is recorded');
    expect(ROUTER_INSTRUCTIONS).toContain('"ubah revisi deck ke todo"');
    expect(ROUTER_INSTRUCTIONS).toContain('Reopening is never task/create');
    expect(ROUTER_INSTRUCTIONS).toContain('can NEVER be create');
    expect(ROUTER_INSTRUCTIONS).toContain('"ubah revisi deck ke todo" is exactly one task/update action');
    expect(ROUTER_INSTRUCTIONS).toContain('not a second action');
    expect(ROUTER_INSTRUCTIONS).toContain('"revisi deck ga usah pake deadline" is exactly one task/update');
    expect(ROUTER_INSTRUCTIONS).toContain('"ubah prioritas revisi deck jadi paling tinggi"');
    expect(ROUTER_INSTRUCTIONS).toContain('"tambahin tag kantor ke tugas proposal"');
    expect(ROUTER_INSTRUCTIONS).toContain('are each exactly one task/update');
    expect(ROUTER_INSTRUCTIONS).toContain('Relative changes to an existing event');
    expect(ROUTER_INSTRUCTIONS).toContain('never ask the user to repeat schedule data already stored');
    expect(ROUTER_INSTRUCTIONS).toContain('"tambahin tag revisi di task revisi deck"');
    expect(ROUTER_INSTRUCTIONS).toContain('can NEVER be a read, create, or memory action');
    expect([...allowedTools(intent('task', 'update'))]).toEqual([
      'search_items', 'update_item',
    ]);
    expect(allowedTools(intent('task', 'update')).has('create_item')).toBe(false);
  });
  it('rejects unsupported document updates so the AI classifier is retried', async () => {
    const wrong = intent('document', 'update');
    expect(acceptedIntent(wrong)).toEqual(unclearIntent());

    const client = {
      create: vi.fn().mockResolvedValue(classification(wrong)),
    } as unknown as ResponsesClient;
    const result = await classify(client, config, {
      userId: 'user',
      text: 'ganti ide app laundry jadi app kasir dong',
    });

    expect(result.failed).toBe(true);
    expect(result.intent.scope).toBe('unclear');
    expect(ROUTER_INSTRUCTIONS).toContain('is exactly memory/update');
    expect(ROUTER_INSTRUCTIONS).toContain(
      '"salah, rumah321" after "catat WiFi rumah passwordnya rumah123"',
    );
    expect(ROUTER_INSTRUCTIONS).toContain(
      'history only contains the prior user request',
    );
    expect(ROUTER_INSTRUCTIONS).toContain(
      'A latest message that is self-contained',
    );
    expect(ROUTER_INSTRUCTIONS).toContain(
      'refers to that complete WiFi fact',
    );
    expect(ROUTER_INSTRUCTIONS).toContain(
      'A failed prior action is not pending work',
    );
    expect(ROUTER_INSTRUCTIONS).toContain('FINAL MEMORY GROUNDING PRIORITY');
    expect(ROUTER_INSTRUCTIONS).toContain(
      'it never resumes or describes an older failed action',
    );
    expect(ROUTER_INSTRUCTIONS).toContain('a negative reply such as "tidak"');
    expect(ROUTER_INSTRUCTIONS).toContain(
      'User-authored caption text outside <isi-lampiran> authorizes an action',
    );
    expect(ROUTER_INSTRUCTIONS).toContain(
      'other captionless attachments are file/read',
    );
  });
  it('treats a captionless attachment as a read and never as a mutation', async () => {
    const client = { create: vi.fn() } as unknown as ResponsesClient;
    const result = await classify(client, config, {
      userId: 'user',
      text: '<isi-lampiran nama="image.jpg">\nTotal: 43.500\n</isi-lampiran>',
      history: [
        { role: 'user', content: 'ubah rekening BNI saya' },
        { role: 'assistant', content: 'Belum ada yang aku ubah.' },
      ],
      state: {
        version: 1,
        at: new Date().toISOString(),
        actions: [
          { entity: 'memory', operation: 'update', explicitMutation: true },
        ],
        pendingQuestion: 'Detail mana yang mau diubah?',
        results: [],
      },
    });

    expect(result.failed).toBe(false);
    expect(result.intent.actions).toEqual([
      { entity: 'file', operation: 'read', explicitMutation: false },
    ]);
    expect(result.intent.readMode).toBe('detail');
    expect(client.create).not.toHaveBeenCalled();
  });
  it('routes forgetting stored information to deletion and limits it to one write', () => {
    expect(ROUTER_INSTRUCTIONS).toContain(
      '"Lupakan nomor rekening BCA saya" is exactly memory/delete',
    );
    const deletion = intent('memory', 'delete');
    const found = evidence('search_memory', {
      ok: true,
      memories: [{
        id: 'bank-memory', kind: 'fact', title: null,
        content: 'Nomor rekening BCA: 8993892938',
      }],
    });
    const removed = evidence(
      'delete_memory',
      { ok: true, id: 'bank-memory' },
      { id: 'bank-memory' },
    );

    expect(permitsCall(deletion, 'delete_memory', { id: 'bank-memory' }, [found]))
      .toBe(true);
    expect(permitsCall(
      deletion,
      'delete_memory',
      { id: 'bank-memory' },
      [found, removed],
    )).toBe(false);
    expect(allowedTools(deletion)).not.toContain('update_memory');
  });
  it('asks about every contradictory schedule field without guessing alternatives', () => {
    const guidance = situationFor({
      ...intent('event', 'create'), scope: 'unclear', needsClarification: true,
    });

    expect(guidance).toContain('weekday that disagrees with a relative day');
    expect(guidance).toContain('end time that is not after its start time');
    expect(guidance).toContain('without proposing guessed alternatives');
  });
  it('clears stale actions and retrieval flags from an AI closing decision', () => {
    const closed = acceptedIntent({ ...intent('reminder', 'read'),
      conversation: 'acknowledgement', needsMemory: true, allResults: true });
    expect(closed).toMatchObject({ scope: 'out_of_scope', actions: [],
      needsMemory: false, needsClarification: false, readMode: 'none', allResults: false });
    expect([...allowedTools(closed)]).toEqual([]);
  });
  it('preserves requested work when AI identifies a mixed thanks-and-action turn', () => {
    for (const operation of ['read', 'update'] as const) {
      const work = intent('reminder', operation);
      expect(acceptedIntent(work)).toEqual(work);
      expect(allowedTools(acceptedIntent(work)).has('search_items')).toBe(true);
    }
  });
  it('does not replace an uncertain AI decision with keyword-derived actions', async () => {
    const client = { create: vi.fn().mockResolvedValue(classification({})) } as unknown as ResponsesClient;
    const result = await classify(client, config, {
      userId: '1', text: 'udah ada, coba cari link meeting yang tadi',
      state: { version: 1, at: new Date().toISOString(),
        actions: [{ entity: 'reminder', operation: 'read', explicitMutation: false }],
        pendingQuestion: 'Yang mana?', results: [] },
    });
    expect(result.failed).toBe(true);
    expect(result.intent.scope).toBe('unclear');
    expect([...allowedTools(result.intent)]).toEqual([]);
  });
  it('uses an AI decision to turn conflict approval into a required event creation', async () => {
    const client = { create: vi.fn().mockResolvedValue(pendingClassification('approve')) } as unknown as ResponsesClient;
    const result = await classify(client, config, {
      userId: '1', text: 'ya tetep buat',
      history: [
        { role: 'user', content: 'kamis besok jam 2 siang ada meeting project' },
        { role: 'assistant', content: '“Meeting project” bentrok dengan “Meeting vendor”. Tetap buat acaranya?' },
      ],
      state: {
        version: 1, at: new Date().toISOString(),
        actions: [{ entity: 'event', operation: 'create', explicitMutation: true }],
        pendingQuestion: '“Meeting project” bentrok dengan “Meeting vendor”. Tetap buat acaranya?',
        pendingConfirmation: { type: 'event_conflict', tool: 'create_item' },
        results: [],
      },
    });

    expect(result).toMatchObject({
      failed: false,
      intent: {
        scope: 'in_scope',
        actions: [{ entity: 'event', operation: 'create', explicitMutation: true }],
      },
    });
    expect(client.create).toHaveBeenCalledTimes(1);
    expect(client.create.mock.calls[0][0]).toMatchObject({
      toolChoice: 'required',
      tools: [expect.objectContaining({ name: 'classify_pending_confirmation' })],
    });
  });
  it('uses an AI decision to cancel a pending conflicting event without a write', async () => {
    const client = { create: vi.fn().mockResolvedValue(pendingClassification('reject')) } as unknown as ResponsesClient;
    const result = await classify(client, config, {
      userId: '1', text: 'jangan jadi',
      state: {
        version: 1, at: new Date().toISOString(),
        actions: [{ entity: 'event', operation: 'create', explicitMutation: true }],
        pendingQuestion: 'Tetap buat acaranya?',
        pendingConfirmation: { type: 'event_conflict', tool: 'create_item' },
        results: [],
      },
    });

    expect(result.intent).toMatchObject({
      scope: 'out_of_scope', conversation: 'acknowledgement', actions: [],
    });
  });
  it('pins the non-reasoning router temperature so identical messages classify identically', async () => {
    const client = { create: vi.fn().mockResolvedValue(classification(intent('task', 'update'))) } as unknown as ResponsesClient;
    await classify(client, { ...config, routerModel: 'gpt-4o-mini' }, {
      userId: '1', text: 'tambahin tag revisi di task revisi deck',
    });
    expect(client.create).toHaveBeenCalledWith(expect.objectContaining({
      model: 'gpt-4o-mini',
      temperature: 0,
    }));
  });
  it('isolates relative mutation dates from conversation history', async () => {
    const client = { create: vi.fn()
      .mockResolvedValueOnce(mutationDateClassification('none'))
      .mockResolvedValueOnce(mutationDateClassification('next_week_friday')) } as unknown as ResponsesClient;

    await expect(isolatedMutationDatePreset(client, config, 'meeting Budi besok jam 2'))
      .resolves.toMatchObject({ preset: 'none' });
    await expect(isolatedMutationDatePreset(client, config, 'maksudku Jumat minggu depan'))
      .resolves.toMatchObject({ preset: 'next_week_friday' });
    expect(client.create).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(client.create.mock.calls[0][0].input)).not.toContain('history');
  });
  it('fails closed on malformed, low-confidence, unauthorized or uncertain mutations', () => {
    for (const value of [{}, { ...intent(), confidence: 0.7 }, { ...intent(), needsClarification: true },
      { ...intent(), actions: [{ entity: 'memory', operation: 'create', explicitMutation: false }] }]) {
      expect(acceptedIntent(value).scope).toBe('unclear');
    }
  });
  it('searches before clarifying a safe read-only lookup', () => {
    const lookup = acceptedIntent({ ...intent('event', 'read'), needsClarification: true });
    expect(lookup).toMatchObject({ scope: 'in_scope', needsClarification: false });
    expect([...allowedTools(lookup)]).toEqual(['search_items']);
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
    expect([...allowedTools(intent('task', 'delete'))]).toEqual(['search_items', 'delete_item']);
    expect(allowedTools(intent('task', 'read')).has('delete_item')).toBe(false);
    expect(permitsCall(intent('task', 'create'), 'create_item', { kind: 'reminder' }, [])).toBe(false);
    const created = [evidence('create_item', { ok: true, kind: 'task' }, { kind: 'task' })];
    expect(permitsCall(intent('task', 'create'), 'create_item', { kind: 'task' }, created)).toBe(false);
    expect(permitsCall({ ...intent('task', 'create'), actions: [
      ...intent('task', 'create').actions,
      ...intent('task', 'create').actions,
    ] }, 'create_item', { kind: 'task' }, created)).toBe(true);
  });
  it('does not expose the postponed PDF transformation tool', () => {
    const pdfIntent = intent('document', 'transform');
    expect([...allowedTools(pdfIntent)]).toEqual([]);
    const found = [evidence('search_files', { ok: true, files: [{ id: 'file-1' }, { id: 'file-2' }] })];
    expect(permitsCall(pdfIntent, 'create_document_job', { input_ids: ['file-1', 'file-2'] }, found)).toBe(false);
    expect(permitsCall(pdfIntent, 'create_document_job', { input_ids: ['file-1', 'other-user-file'] }, found)).toBe(false);
  });
  it('keeps entity-specific lists out of the mixed agenda tool', () => {
    expect([...allowedTools(intent('task', 'read'))]).toEqual(['search_items']);
    expect([...allowedTools(intent('reminder', 'read'))]).toEqual(['search_items']);
    expect([...allowedTools(intent('event', 'read'))]).toEqual(['search_items']);
    expect([...allowedTools(intent('agenda', 'read'))]).toEqual(['get_agenda', 'search_items']);
    expect(ROUTER_INSTRUCTIONS).toContain('"tugas gue apa aja" is task/read only');
  });
  it('requires a fresh result of the right kind before changing an ID', () => {
    const read = [evidence('search_items', { ok: true, items: [
      { id: '1', kind: 'task' }, { id: '2', kind: 'event' }, { id: '3', kind: 'task' },
    ] })];
    expect(permitsCall(intent('task', 'delete'), 'delete_item', { id: '1' }, [])).toBe(false);
    expect(permitsCall(intent('task', 'delete'), 'delete_item', { id: '1' }, read)).toBe(true);
    expect(permitsCall(intent('task', 'delete'), 'delete_item', { id: '2' }, read)).toBe(false);
    const deleted = [...read, evidence('delete_item', { ok: true, id: '1' }, { id: '1' })];
    expect(permitsCall(intent('task', 'delete'), 'delete_item', { id: '1' }, deleted)).toBe(false);
    expect(permitsCall(intent('task', 'delete'), 'delete_item', { id: '3' }, deleted)).toBe(false);
    expect(permitsCall({ ...intent('task', 'delete'), actions: [
      ...intent('task', 'delete').actions,
      ...intent('task', 'delete').actions,
    ] }, 'delete_item', { id: '3' }, deleted)).toBe(true);
    const updated = [...read, evidence('update_item', { ok: true, id: '1', kind: 'task' }, { id: '1' })];
    expect(permitsCall(intent('task', 'update'), 'update_item', { id: '1' }, updated)).toBe(false);
    expect(permitsCall({ ...intent('task', 'update'), actions: [
      ...intent('task', 'update').actions,
      ...intent('task', 'update').actions,
    ] }, 'update_item', { id: '3' }, updated)).toBe(true);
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
});

describe('grounded response', () => {
  it('does not accept a bare title as confirmation of a status update', () => {
    const changed = [
      evidence('search_items', { ok: true, items: [{
        id: 'task-1', kind: 'task', title: 'revisi deck', status: 'done',
      }] }),
      evidence('update_item', {
        ok: true, id: 'task-1', kind: 'task', title: 'revisi deck', status: 'active',
      }, { id: 'task-1', status: 'active' }),
    ];

    expect(replyIssues(intent('task', 'update'), changed, 'revisi deck'))
      .toContain('It does not say that “revisi deck” now has status active.');
    expect(groundedReply(intent('task', 'update'), changed, 'revisi deck', false))
      .toContain('status belum mulai');
  });
  it('confirms the new event end time instead of an unchanged status', () => {
    const changed = [evidence('update_item', {
      ok: true, id: 'event-1', kind: 'event', title: 'Ketemu Budi', status: 'active',
      due_at: '2026-09-22T17:00:00+07:00', ends_at: '2026-09-22T18:30:00+07:00',
    }, { id: 'event-1', ends_at: '2026-09-22T18:30:00+07:00' })];

    expect(replyIssues(intent('event', 'update'), changed,
      'Ketemu Budi sudah diubah untuk pukul 17.00.')).toContain(
      'It omits the new end time 18.30 for “Ketemu Budi”.',
    );
    const receipt = groundedReply(intent('event', 'update'), changed, '', false);
    expect(receipt).toContain('17.00–18.30');
    expect(receipt).not.toContain('status belum mulai');
  });
  it('confirms the updated location stored in the event body', () => {
    const changed = [evidence('update_item', {
      ok: true, id: 'event-1', kind: 'event', title: 'Lunch dengan Rina', status: 'active',
      body: 'Lokasi: Richeese', due_at: '2026-09-25T12:00:00+07:00', ends_at: '2026-09-25T13:00:00+07:00',
    }, { id: 'event-1', body: 'Lokasi: Richeese' })];

    expect(replyIssues(intent('event', 'update'), changed,
      'Lunch dengan Rina sudah diubah.')).toContain(
      'It omits the updated detail “Richeese” for “Lunch dengan Rina”.',
    );
    expect(groundedReply(intent('event', 'update'), changed, '', false))
      .toContain('dengan lokasi Richeese');
  });
  it('confirms a fact update with its stored value instead of returning only its title', () => {
    const changed = [
      evidence('search_memory', { ok: true, memories: [{
        id: 'wifi-memory', kind: 'fact', title: 'WiFi rumah password',
        content: 'WiFi rumah password: rumah123',
      }] }),
      evidence('update_memory', {
        ok: true, id: 'wifi-memory', kind: 'fact',
        title: 'WiFi rumah password', content: 'WiFi rumah password: rumah321',
      }, {
        id: 'wifi-memory', title: null,
        content: 'WiFi rumah password: rumah321', importance: null, tags: null,
      }),
    ];
    const memoryUpdate = intent('memory', 'update');

    expect(replyIssues(memoryUpdate, changed, 'WiFi rumah password')).toEqual([
      'It omits the stored memory value “rumah321” for “WiFi rumah password”.',
      'It does not confirm that “WiFi rumah password” was updated.',
    ]);
    expect(JSON.parse(outcomeLedger(changed)).changed[0]).toMatchObject({
      action: 'update_memory', content: 'WiFi rumah password: rumah321',
    });
    expect(groundedReply(memoryUpdate, changed, 'WiFi rumah password', false))
      .toBe('*📝 Catatan diperbarui*\n\n📄 WiFi rumah password sudah aku ubah menjadi rumah321.');
  });
  it('confirms a newly saved fact with its value instead of returning only its title', () => {
    const changed = [evidence('save_memory', {
      ok: true, id: 'bank-memory', kind: 'fact',
      title: 'Rekening BRI', content: 'Rekening BRI: 0923242342',
    })];
    const memoryCreate = intent('memory', 'create');

    expect(replyIssues(memoryCreate, changed, 'Rekening BRI')).toEqual([
      'It omits the stored memory value “••••2342” for “Rekening BRI”.',
      'It does not confirm that “Rekening BRI” was saved.',
    ]);
    expect(groundedReply(memoryCreate, changed, 'Rekening BRI', false))
      .toBe('*📝 Catatan tersimpan*\n\n📄 Rekening BRI sudah aku simpan sebagai ••••2342.');
  });
  it('combines duplicate-title delete receipts into one counted confirmation', () => {
    const deleted = [
      evidence('delete_item', { ok: true, id: 'event-1', kind: 'event', title: 'Meeting project' }, { id: 'event-1' }),
      evidence('delete_item', { ok: true, id: 'event-2', kind: 'event', title: 'Meeting project' }, { id: 'event-2' }),
    ];
    const twoDeletes = { ...intent('event', 'delete'), actions: [
      { entity: 'event', operation: 'delete', explicitMutation: true },
      { entity: 'event', operation: 'delete', explicitMutation: true },
    ] } satisfies Intent;

    expect(groundedReply(twoDeletes, deleted, '', false))
      .toBe('*🗑️ Acara dihapus*\n\n2 acara “Meeting project” sudah aku hapus.');
  });
  it('rejects a save claim without a write, including after read-only tools', () => {
    const claim = 'Jam 10 pagi telah tersimpan sebagai acara.';
    expect(unverifiedSuccess(claim, [])).toBe(true);
    expect(unverifiedSuccess('I have saved the meeting.', [])).toBe(true);
    expect(unverifiedSuccess('Pengingat belum tersimpan. Mau hari apa?', [])).toBe(false);
    const reads = [evidence('search_memory', { ok: true, memories: [] })];
    expect(replyIssues(intent('memory', 'read'), reads, claim)).toHaveLength(1);
    expect(groundedReply(intent('memory', 'read'), reads, claim, false)).toBe('Belum ada perubahan yang tersimpan.');
    expect(unverifiedSuccess(claim, [evidence('create_item', { ok: true })])).toBe(false);
  });
  it('allows acknowledging storage that ingestion already completed for a captionless attachment', () => {
    const fileRead = intent('file', 'read');
    const reads = [evidence('search_files', {
      ok: true,
      files: [{ id: 'file-1', filename: 'image.jpg', detectedType: 'receipt' }],
    })];
    const request = '<isi-lampiran nama="image.jpg" jenis="receipt">\nTotal 43.500\n</isi-lampiran>';

    expect(replyIssues(
      fileRead,
      reads,
      'File sudah tersimpan. Ini struk BreadTalk dengan total Rp43.500. Mau aku catat sebagai pengeluaran?',
      request,
    )).toEqual([]);
    expect(replyIssues(
      fileRead,
      reads,
      'File sudah tersimpan. Pengingatnya juga sudah disimpan.',
      request,
    )).toContain(
      'It claims a completed change, but no successful write was recorded in this turn. Do not claim success; ask for the missing details or explain that nothing was saved.',
    );
  });
  it('rejects any mutation confirmation when no write completed, regardless of wording', () => {
    const proposed = 'Siap, aku ganti judul catatan jadi Ide bikin app kasir.';
    const reads = [evidence('search_files', { ok: true, files: [] })];

    expect(unverifiedSuccess(proposed, reads)).toBe(true);
    expect(replyIssues(intent('document', 'update'), reads, proposed)).toContain(
      'No requested change completed in this turn. Do not claim or imply that anything was changed.',
    );
    expect(groundedReply(intent('document', 'update'), reads, proposed, false))
      .toContain('Belum ada yang aku ubah');
  });
  it('allows a detail answer without unrelated titles but still checks list completeness', () => {
    const data = [evidence('search_items', { ok: true, items: [
      { id: '1', title: 'Minum vitamin' },
      { id: '2', title: 'Meeting famget', body: 'Meeting offline di Sudirman dengan anak kantor' },
    ] })];
    const detail = { ...intent('reminder', 'read'), readMode: 'detail' as const };
    expect(replyIssues(detail, data, 'Sama anak kantor.', 'meeting sama siapa?')).toEqual([]);
    expect(replyIssues({ ...detail, readMode: 'list' }, data, 'Meeting famget', 'apa aja jadwal besok?'))
      .toEqual(['It leaves out found items: “Minum vitamin”.']);
    expect(groundedReply(detail, data, '', false)).not.toContain('Minum vitamin');
  });
  it('omits empty failure sections while retaining real partial failures', () => {
    const saved = evidence('create_item', { ok: true, title: 'Bayar pajak', kind: 'reminder' });
    const success = JSON.parse(outcomeLedger([saved]));
    expect(success).not.toHaveProperty('not_done');
    expect(success.changed).toEqual([{ action: 'create_item', title: 'Bayar pajak', kind: 'reminder' }]);

    const partial = JSON.parse(outcomeLedger([
      saved,
      evidence('create_item', { ok: false, reason: 'Missing schedule' }),
    ]));
    expect(partial.changed).toEqual(success.changed);
    expect(partial.not_done).toEqual([{ action: 'create_item', reason: 'Missing schedule' }]);
  });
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
  it('asks the price for an unpriced coffee purchase without recording it', async () => {
    const incomplete = { ...intent('finance', 'create'), scope: 'unclear', needsClarification: true };
    const client = { isConfigured: true, create: vi.fn()
      .mockResolvedValueOnce(classification(incomplete))
      .mockResolvedValueOnce({ text: 'Belum ada yang aku ubah. Kasih detail atau item dulu.', toolCalls: [], usage }) };
    const agent = new AgentService(client as unknown as ResponsesClient, [],
      { isConfigured: false } as MemoriesService,
      { getOrThrow: () => config } as unknown as ConfigService);
    const reply = await agent.respond({ user, preference: null,
      text: 'beli kopi cash tadi pagi', now: new Date('2026-09-26T03:00:00Z') });
    expect(reply.text).toBe('Harganya berapa?');
    expect(reply.toolCalls).toBe(0);
    expect(reply.conversationState?.pendingQuestion).toBe('Harganya berapa?');
  });
  it('updates a just-saved fact from a short correction using its prior subject', async () => {
    const updateArgs = {
      id: 'wifi-memory',
      title: null,
      content: 'Password WiFi rumah: rumah321',
      importance: null,
      tags: null,
    };
    const client = { isConfigured: true, create: vi.fn()
      .mockResolvedValueOnce(classification(intent('memory', 'update')))
      .mockResolvedValueOnce({ text: null, toolCalls: [{
        type: 'function_call', call_id: 'find', name: 'search_memory',
        arguments: JSON.stringify({
          query: 'WiFi rumah password rumah123', kind: 'fact',
        }),
      }], usage })
      .mockResolvedValueOnce({ text: null, toolCalls: [{
        type: 'function_call', call_id: 'update', name: 'update_memory',
        arguments: JSON.stringify(updateArgs),
      }], usage })
      .mockResolvedValueOnce({
        text: 'Password WiFi rumah sudah dikoreksi menjadi rumah321.',
        toolCalls: [], usage,
      }) };
    const search = vi.fn().mockResolvedValue(JSON.stringify({
      ok: true,
      found: 1,
      memories: [{
        id: 'wifi-memory', kind: 'fact', title: null,
        content: 'Password WiFi rumah: rumah123',
      }],
    }));
    const update = vi.fn().mockResolvedValue(JSON.stringify({
      ok: true,
      id: 'wifi-memory',
      kind: 'fact',
      title: null,
      content: updateArgs.content,
    }));
    const agent = new AgentService(client as unknown as ResponsesClient, [
      { definition: { name: 'search_memory', type: 'function', description: '', strict: true, parameters: {} }, run: search },
      { definition: { name: 'update_memory', type: 'function', description: '', strict: true, parameters: {} }, run: update },
    ], { isConfigured: false } as MemoriesService,
    { getOrThrow: () => config } as unknown as ConfigService);

    const reply = await agent.respond({
      user,
      preference: null,
      text: 'salah, rumah321',
      history: [
        { role: 'user', content: 'catat WiFi rumah passwordnya rumah123' },
        { role: 'assistant', content: 'WiFi rumah password telah disimpan.' },
      ],
    });

    expect(search).toHaveBeenCalledWith(
      { query: 'WiFi rumah password rumah123', kind: 'fact' },
      expect.anything(),
    );
    expect(update).toHaveBeenCalledWith(updateArgs, expect.anything());
    expect(JSON.stringify(client.create.mock.calls[1][0].input)).toContain(
      'never using only the replacement value',
    );
    expect(client.create.mock.calls[1][0].tools.map((tool: { name: string }) => tool.name))
      .toEqual(['search_memory']);
    expect(reply.text).toContain('rumah321');
    expect(reply.conversationState?.successfulMutations).toEqual(['update_memory']);
  });

  it('grounds a complete repeated save in its latest value instead of failed update state', async () => {
    const updateArgs = {
      id: 'wifi-memory',
      title: null,
      content: 'Password WiFi rumah: rumah123',
      importance: null,
      tags: null,
    };
    const client = { isConfigured: true, create: vi.fn()
      .mockResolvedValueOnce(classification(intent('memory', 'update')))
      .mockResolvedValueOnce({ text: null, toolCalls: [{
        type: 'function_call', call_id: 'find', name: 'search_memory',
        arguments: JSON.stringify({
          query: 'WiFi rumah password rumah123', kind: 'fact',
        }),
      }], usage })
      .mockResolvedValueOnce({ text: null, toolCalls: [{
        type: 'function_call', call_id: 'update', name: 'update_memory',
        arguments: JSON.stringify(updateArgs),
      }], usage })
      .mockResolvedValueOnce({
        text: 'Password WiFi rumah telah diperbarui.', toolCalls: [], usage,
      }) };
    const search = vi.fn().mockResolvedValue(JSON.stringify({
      ok: true,
      found: 1,
      memories: [{
        id: 'wifi-memory', kind: 'fact', title: null,
        content: 'Password WiFi rumah: rumah123',
      }],
    }));
    const update = vi.fn().mockResolvedValue(JSON.stringify({
      ok: true, id: 'wifi-memory', kind: 'fact', title: null,
      content: updateArgs.content,
    }));
    const agent = new AgentService(client as unknown as ResponsesClient, [
      { definition: { name: 'search_memory', type: 'function', description: '', strict: true, parameters: {} }, run: search },
      { definition: { name: 'update_memory', type: 'function', description: '', strict: true, parameters: {} }, run: update },
    ], { isConfigured: false } as MemoriesService,
    { getOrThrow: () => config } as unknown as ConfigService);

    const reply = await agent.respond({
      user,
      preference: null,
      text: 'catat WiFi rumah passwordnya rumah123',
      now: new Date('2026-09-22T08:04:57.079Z'),
      history: [
        { role: 'user', content: 'catat WiFi rumah passwordnya rumah123' },
        { role: 'assistant', content: 'WiFi rumah password telah disimpan.' },
        { role: 'user', content: 'salah, rumah321' },
        { role: 'assistant', content: 'Belum ada yang aku ubah. Kasih detail atau item yang kamu maksud dulu.' },
      ],
      conversationState: {
        version: 1,
        at: '2026-09-22T07:49:15.585Z',
        actions: [{
          entity: 'memory', operation: 'update', explicitMutation: true,
        }],
        pendingQuestion: null,
        successfulMutations: [],
        results: [],
      },
    });

    expect(search).toHaveBeenCalledWith(
      { query: 'WiFi rumah password rumah123', kind: 'fact' },
      expect.anything(),
    );
    expect(update).toHaveBeenCalledWith(updateArgs, expect.anything());
    expect(JSON.stringify(client.create.mock.calls[1][0].input)).toContain(
      'ground the search and replacement exclusively in that latest message',
    );
    expect(JSON.stringify(client.create.mock.calls[1][0].input)).toContain(
      'still call update_memory with the same complete content',
    );
    expect(reply.text).not.toContain('yang tadi');
    expect(reply.conversationState?.actions).toEqual([{
      entity: 'memory', operation: 'update', explicitMutation: true,
    }]);
    expect(reply.conversationState?.successfulMutations).toEqual(['update_memory']);
  });

  it('deletes a bank-account memory instead of overwriting it with a tombstone', async () => {
    const client = { isConfigured: true, create: vi.fn()
      .mockResolvedValueOnce(classification(intent('memory', 'delete')))
      .mockResolvedValueOnce({ text: null, toolCalls: [{
        type: 'function_call', call_id: 'find', name: 'search_memory',
        arguments: JSON.stringify({ query: 'nomor rekening BCA', kind: 'fact' }),
      }], usage })
      .mockResolvedValueOnce({ text: null, toolCalls: [{
        type: 'function_call', call_id: 'delete', name: 'delete_memory',
        arguments: JSON.stringify({ id: 'bank-memory' }),
      }], usage })
      .mockResolvedValueOnce({
        text: 'Nomor rekening BCA sudah aku hapus.',
        toolCalls: [], usage,
      }) };
    const search = vi.fn().mockResolvedValue(JSON.stringify({
      ok: true,
      found: 1,
      memories: [{
        id: 'bank-memory', kind: 'fact', title: null,
        content: 'Nomor rekening BCA: 8993892938',
      }],
    }));
    const remove = vi.fn().mockResolvedValue(JSON.stringify({
      ok: true,
      id: 'bank-memory',
    }));
    const update = vi.fn();
    const agent = new AgentService(client as unknown as ResponsesClient, [
      { definition: { name: 'search_memory', type: 'function', description: '', strict: true, parameters: {} }, run: search },
      { definition: { name: 'delete_memory', type: 'function', description: '', strict: true, parameters: {} }, run: remove },
      { definition: { name: 'update_memory', type: 'function', description: '', strict: true, parameters: {} }, run: update },
    ], { isConfigured: false } as MemoriesService,
    { getOrThrow: () => config } as unknown as ConfigService);

    const reply = await agent.respond({
      user,
      preference: null,
      text: 'lupakan nomor rekening BCA saya',
    });

    expect(search).toHaveBeenCalledWith(
      { query: 'nomor rekening BCA', kind: 'fact' },
      expect.anything(),
    );
    expect(remove).toHaveBeenCalledOnce();
    expect(update).not.toHaveBeenCalled();
    expect(reply.conversationState?.successfulMutations).toEqual(['delete_memory']);
  });

  it('retries a document misclassification and updates the saved note instead', async () => {
    const updateArgs = {
      id: 'note-laundry',
      title: 'Ide bikin app kasir',
      content: 'Ide membuat aplikasi kasir untuk mencatat produk, transaksi, stok, dan laporan penjualan.',
      importance: null,
      tags: null,
    };
    const client = { isConfigured: true, create: vi.fn()
      .mockResolvedValueOnce(classification(intent('document', 'update')))
      .mockResolvedValueOnce(classification(intent('memory', 'update')))
      .mockResolvedValueOnce({ text: null, toolCalls: [{
        type: 'function_call', call_id: 'find', name: 'search_memory',
        arguments: JSON.stringify({ query: 'ide app laundry', kind: 'note' }),
      }], usage })
      .mockResolvedValueOnce({ text: null, toolCalls: [{
        type: 'function_call', call_id: 'update', name: 'update_memory',
        arguments: JSON.stringify(updateArgs),
      }], usage })
      .mockResolvedValueOnce({
        text: 'Catatan “Ide bikin app kasir” sudah aku ubah.',
        toolCalls: [], usage,
      }) };
    const search = vi.fn().mockResolvedValue(JSON.stringify({
      ok: true,
      found: 1,
      memories: [{
        id: 'note-laundry', kind: 'note', title: 'Ide bikin app laundry',
        content: 'Ide untuk membuat aplikasi laundry.',
      }],
    }));
    const update = vi.fn().mockResolvedValue(JSON.stringify({
      ok: true,
      id: 'note-laundry',
      kind: 'note',
      title: updateArgs.title,
      content: updateArgs.content,
    }));
    const tools = [
      { definition: { name: 'search_memory', type: 'function', description: '', strict: true, parameters: {} }, run: search },
      { definition: { name: 'update_memory', type: 'function', description: '', strict: true, parameters: {} }, run: update },
    ];
    const agent = new AgentService(client as unknown as ResponsesClient, tools,
      { isConfigured: false } as MemoriesService,
      { getOrThrow: () => config } as unknown as ConfigService);

    const reply = await agent.respond({
      user,
      preference: null,
      text: 'ganti ide app laundry jadi app kasir dong',
      history: [
        { role: 'user', content: 'cariin note ide konten apa aja?' },
        { role: 'assistant', content: 'Berikut note yang cocok:\n- Ide Konten: bahas budgeting anak kos\n- Ide bikin app laundry' },
      ],
    });

    expect(search).toHaveBeenCalledWith(
      { query: 'ide app laundry', kind: 'note' },
      expect.anything(),
    );
    expect(update).toHaveBeenCalledWith(updateArgs, expect.anything());
    expect(reply.text).toContain('Ide bikin app kasir');
    expect(reply.conversationState?.successfulMutations).toEqual(['update_memory']);
  });

  it('grounds a short note choice in the preceding user fact, never the prompt clock', async () => {
    const saveArgs = {
      title: 'Ukuran sepatu', content: 'Ukuran sepatu saya 42.',
      kind: 'note', importance: 3, tags: ['ukuran-sepatu'],
    };
    const client = { isConfigured: true, create: vi.fn()
      .mockResolvedValueOnce(classification(intent('memory', 'create')))
      .mockResolvedValueOnce({ text: null, toolCalls: [{
        type: 'function_call', call_id: 'save', name: 'save_memory',
        arguments: JSON.stringify(saveArgs),
      }], usage })
      .mockResolvedValueOnce({ text: 'Ukuran sepatu 42 sudah disimpan sebagai catatan.', toolCalls: [], usage }) };
    const save = vi.fn().mockResolvedValue(JSON.stringify({
      ok: true, id: 'memory-shoe-size', ...saveArgs,
    }));
    const agent = new AgentService(client as unknown as ResponsesClient,
      [{ definition: { name: 'save_memory', type: 'function', description: '', strict: true, parameters: {} }, run: save }],
      { isConfigured: false } as MemoriesService,
      { getOrThrow: () => config } as unknown as ConfigService);
    const question = 'Mau aku simpan ukuran sepatu 42 sebagai catatan, dan ada pengingat/jadwal yang ingin kamu buat sekarang?';

    const reply = await agent.respond({
      user, preference: null, text: 'catatan',
      now: new Date('2026-09-22T06:24:18.135Z'),
      history: [
        { role: 'user', content: 'ukuran sepatu saya 42' },
        { role: 'assistant', content: question },
      ],
      conversationState: {
        version: 1, at: '2026-09-22T06:23:53.981Z',
        actions: [{ entity: 'finance', operation: 'create', explicitMutation: true }],
        results: [], pendingQuestion: question, successfulMutations: [],
      },
    });

    expect(save).toHaveBeenCalledWith(saveArgs, expect.anything());
    const executionInput = client.create.mock.calls[1][0].input;
    expect(executionInput[2].content).toContain('must be grounded exclusively in user-authored messages');
    const currentTurn = executionInput.findLast((entry: { role: string; content?: string }) =>
      entry.role === 'user' && entry.content?.includes('<waktu>'));
    expect(currentTurn?.content).toContain('<waktu>Waktu sekarang:');
    expect(currentTurn?.content).toContain('bukan isi dari pengguna');
    expect(reply.text).toContain('📄 Isi: Ukuran sepatu aku 42.');
  });

  it('asks the AI classifier again when semantic routing fails', async () => {
    const client = { isConfigured: true, create: vi.fn()
      // No classifier tool call is the production failure this fallback covers.
      .mockResolvedValueOnce({ text: null, refusal: null, toolCalls: [], usage })
      .mockResolvedValueOnce(classification(intent('memory', 'create')))
      .mockResolvedValueOnce({ text: null, refusal: null, toolCalls: [{
        type: 'function_call', call_id: 'save', name: 'save_memory',
        arguments: JSON.stringify({
          title: 'PIC proyek Atlas', content: 'Rina adalah PIC proyek Atlas.',
          kind: 'note', importance: 3, tags: ['atlas', 'pic'],
        }),
      }], usage })
      .mockResolvedValueOnce({ text: 'Catatan “PIC proyek Atlas” sudah disimpan.', toolCalls: [], usage }) };
    const save = vi.fn().mockResolvedValue(JSON.stringify({
      ok: true, id: 'memory-1', title: 'PIC proyek Atlas',
      content: 'Rina adalah PIC proyek Atlas.', kind: 'note',
    }));
    const agent = new AgentService(client as unknown as ResponsesClient,
      [{ definition: { name: 'save_memory', type: 'function', description: '', strict: true, parameters: {} }, run: save }],
      { isConfigured: false } as MemoriesService,
      { getOrThrow: () => config } as unknown as ConfigService);

    const reply = await agent.respond({
      user, preference: null, text: 'catat Rina itu PIC proyek Atlas',
    });

    expect(save).toHaveBeenCalledOnce();
    expect(client.create.mock.calls[2][0].toolChoice).toBe('required');
    expect(client.create.mock.calls[2][0].tools.map((tool: { name: string }) => tool.name))
      .toEqual(['save_memory']);
    expect(reply.text).toContain('PIC proyek Atlas');
    expect(reply.conversationState?.successfulMutations).toEqual(['save_memory']);
  });

  it('enforces the AI-classified local-day range on a tomorrow search', async () => {
    const tomorrow = {
      ...intent('event', 'read'),
      dueAfter: '2026-09-22T00:00:00.000+07:00',
      dueBefore: '2026-09-22T23:59:59.999+07:00',
      timePreset: 'custom',
    } satisfies Intent;
    const client = { isConfigured: true, create: vi.fn()
      .mockResolvedValueOnce(classification(tomorrow))
      .mockResolvedValueOnce({ text: null, toolCalls: [{ type: 'function_call', call_id: 'find', name: 'search_items',
        arguments: JSON.stringify({ query: null, kind: 'event', status: null,
          due_after: null, due_before: null, offset: 0 }) }], usage })
      .mockResolvedValueOnce({ text: 'Ketemu Budi besok.', toolCalls: [], usage }) };
    const search = vi.fn().mockResolvedValue(JSON.stringify({ ok: true, total: 1, items: [
      { id: 'event-1', kind: 'event', title: 'Ketemu Budi', due_at: '2026-09-22T17:00:00+07:00' },
    ] }));
    const agent = new AgentService(client as unknown as ResponsesClient,
      [{ definition: { name: 'search_items', type: 'function', description: '', strict: true, parameters: {} }, run: search }],
      { isConfigured: false } as MemoriesService,
      { getOrThrow: () => config } as unknown as ConfigService);

    await agent.respond({ user, preference: null, text: 'acara besok apa aja?',
      now: new Date('2026-09-21T13:34:00Z') });

    expect(search).toHaveBeenCalledWith(expect.objectContaining({
      due_after: tomorrow.dueAfter,
      due_before: tomorrow.dueBefore,
    }), expect.anything());
  });
  it('replaces an AI-miscalculated weekend with the nearest local Saturday and Sunday', async () => {
    const weekend = {
      ...intent('event', 'read'), timePreset: 'this_weekend' as const,
      dueAfter: '2026-09-24T00:00:00+07:00', dueBefore: '2026-09-24T23:59:59+07:00',
    } satisfies Intent;
    const client = { isConfigured: true, create: vi.fn()
      .mockResolvedValueOnce(classification(weekend))
      .mockResolvedValueOnce({ text: null, toolCalls: [{ type: 'function_call', call_id: 'find', name: 'search_items',
        arguments: JSON.stringify({ query: null, kind: 'event', status: null,
          due_after: null, due_before: null, offset: 0 }) }], usage })
      .mockResolvedValueOnce({ text: 'Tidak ada acara weekend ini.', toolCalls: [], usage }) };
    const search = vi.fn().mockResolvedValue(JSON.stringify({ ok: true, total: 0, items: [] }));
    const agent = new AgentService(client as unknown as ResponsesClient,
      [{ definition: { name: 'search_items', type: 'function', description: '', strict: true, parameters: {} }, run: search }],
      { isConfigured: false } as MemoriesService,
      { getOrThrow: () => config } as unknown as ConfigService);

    await agent.respond({ user, preference: null, text: 'weekend ini ada acara apa?',
      now: new Date('2026-09-21T14:15:00Z') });

    expect(search).toHaveBeenCalledWith(expect.objectContaining({
      due_after: '2026-09-26T00:00:00+07:00',
      due_before: '2026-09-27T23:59:59+07:00',
    }), expect.anything());
  });
  it('updates a just-created event when the next message corrects its date', async () => {
    const correction = { ...intent('event', 'update'), effort: 'complex' as const,
      mutationDatePreset: 'next_week_friday' as const } satisfies Intent;
    const client = { isConfigured: true, create: vi.fn()
      .mockResolvedValueOnce(classification(correction))
      .mockResolvedValueOnce(mutationDateClassification('next_week_friday'))
      .mockResolvedValueOnce({ text: null, toolCalls: [{ type: 'function_call', call_id: 'find', name: 'search_items',
        arguments: JSON.stringify({ query: 'Meeting dengan Klien', kind: 'event', status: null,
          due_after: null, due_before: null, offset: 0 }) }], usage })
      .mockResolvedValueOnce({ text: null, toolCalls: [{ type: 'function_call', call_id: 'move', name: 'update_item',
        // Reproduce the bug: the executor picks the nearest Friday. The semantic
        // preset must replace its calendar date before the tool runs.
        arguments: JSON.stringify({ id: 'meeting-client', due_at: '2026-09-25T14:00:00+07:00',
          ends_at: '2026-09-25T15:00:00+07:00' }) }], usage })
      .mockResolvedValueOnce({ text: 'Meeting dengan Klien sudah dipindahkan.', toolCalls: [], usage }) };
    const search = vi.fn().mockResolvedValue(JSON.stringify({ ok: true, total: 1, items: [{
      id: 'meeting-client', kind: 'event', title: 'Meeting dengan Klien',
      due_at: '2026-09-25T14:00:00+07:00', ends_at: '2026-09-25T15:00:00+07:00',
    }] }));
    const update = vi.fn().mockResolvedValue(JSON.stringify({ ok: true,
      id: 'meeting-client', kind: 'event', title: 'Meeting dengan Klien',
      due_at: '2026-10-02T14:00:00+07:00', ends_at: '2026-10-02T15:00:00+07:00',
    }));
    const agent = new AgentService(client as unknown as ResponsesClient, [
      { definition: { name: 'search_items', type: 'function', description: '', strict: true, parameters: {} }, run: search },
      { definition: { name: 'update_item', type: 'function', description: '', strict: true, parameters: {} }, run: update },
    ], { isConfigured: false } as MemoriesService,
    { getOrThrow: () => config } as unknown as ConfigService);

    const reply = await agent.respond({ user, preference: null, text: 'maksudku Jumat minggu depan',
      now: new Date('2026-09-21T14:33:17Z'), history: [
        { role: 'user', content: 'jadwalkan meeting client Jumat jam 2' },
        { role: 'assistant', content: 'Udah aku simpan sebagai acara: Meeting dengan Klien — 25 Sep 2026, jam 14:00–15:00.' },
      ], conversationState: { version: 1, at: '2026-09-21T14:33:15Z',
        actions: [{ entity: 'event', operation: 'create', explicitMutation: true }],
        pendingQuestion: null, successfulMutations: ['create_item'], results: [] } });

    expect(search).toHaveBeenCalledWith(expect.objectContaining({ due_after: null, due_before: null }), expect.anything());
    expect(update).toHaveBeenCalledWith(expect.objectContaining({
      id: 'meeting-client', due_at: '2026-10-02T14:00:00+07:00', ends_at: '2026-10-02T15:00:00+07:00',
    }), expect.anything());
    expect(reply.text).toContain('Jumat, 2 Oktober pukul 14.00–15.00');
  });
  it('retries a transient router failure for a contextual follow-up', async () => {
    const client = { isConfigured: true, create: vi.fn()
      .mockResolvedValueOnce(classification({}))
      .mockResolvedValueOnce(classification(intent('event', 'read')))
      .mockResolvedValueOnce({ text: null, toolCalls: [{ type: 'function_call', call_id: 'find', name: 'search_items',
        arguments: JSON.stringify({ query: 'Meeting vendor', kind: 'event' }) }], usage })
      .mockResolvedValueOnce({ text: 'Ada dua Meeting vendor.', toolCalls: [], usage }) };
    const search = vi.fn().mockResolvedValue(JSON.stringify({ ok: true, total: 2, items: [
      { id: 'event-1', kind: 'event', title: 'Meeting vendor' },
      { id: 'event-2', kind: 'event', title: 'Meeting vendor' },
    ] }));
    const agent = new AgentService(client as unknown as ResponsesClient,
      [{ definition: { name: 'search_items', type: 'function', description: '', strict: true, parameters: {} }, run: search }],
      { isConfigured: false } as MemoriesService,
      { getOrThrow: () => config } as unknown as ConfigService);

    const reply = await agent.respond({
      user, preference: null, text: 'cek keduanya',
      history: [{ role: 'assistant', content: 'Ada dua acara yang cocok. Mau cek keduanya?' }],
      conversationState: {
        version: 1, at: new Date().toISOString(),
        actions: [{ entity: 'event', operation: 'read', explicitMutation: false }],
        pendingQuestion: 'Ada dua acara yang cocok. Mau cek keduanya?',
        results: [{ tool: 'search_items', ids: ['event-1', 'event-2'], total: 2, nextOffset: null }],
      },
    });

    expect(search).toHaveBeenCalledTimes(1);
    expect(client.create.mock.calls[1][0].tools[0].name).toBe('classify_intent');
    expect(reply.text).toContain('dua Meeting vendor');
  });
  it('executes create_item before replying to an AI-approved conflict confirmation', async () => {
    const client = { isConfigured: true, create: vi.fn()
      .mockResolvedValueOnce(pendingClassification('approve'))
      .mockResolvedValueOnce({ text: null, toolCalls: [{ type: 'function_call', call_id: 'create', name: 'create_item',
        arguments: JSON.stringify({ kind: 'event', title: 'Meeting project',
          due_at: '2026-09-22T14:00:00+07:00', ends_at: '2026-09-22T15:00:00+07:00' }) }], usage })
      .mockResolvedValueOnce({ text: 'Meeting project sudah dibuat.', toolCalls: [], usage }) };
    const create = vi.fn(async (args: Record<string, unknown>, context: { allowEventConflict?: boolean }) =>
      JSON.stringify({ ok: true, title: args.title, kind: args.kind,
        due_at: args.due_at, ends_at: args.ends_at, conflictApproved: context.allowEventConflict }));
    const agent = new AgentService(client as unknown as ResponsesClient,
      [{ definition: { name: 'create_item', type: 'function', description: '', strict: true, parameters: {} }, run: create }],
      { isConfigured: false } as MemoriesService,
      { getOrThrow: () => config } as unknown as ConfigService);
    const question = '“Meeting project” bentrok dengan “Meeting vendor”. Tetap buat acaranya?';

    const reply = await agent.respond({
      user, preference: null, text: 'ya tetep buat',
      history: [
        { role: 'user', content: 'kamis besok jam 2 siang ada meeting project' },
        { role: 'assistant', content: question },
      ],
      conversationState: {
        version: 1, at: new Date().toISOString(),
        actions: [{ entity: 'event', operation: 'create', explicitMutation: true }],
        pendingQuestion: question,
        pendingConfirmation: { type: 'event_conflict', tool: 'create_item' },
        results: [],
      },
    });

    expect(create).toHaveBeenCalledTimes(1);
    expect(create.mock.calls[0][1]).toMatchObject({ allowEventConflict: true });
    expect(client.create.mock.calls[1][0]).toMatchObject({ toolChoice: 'required' });
    expect(reply.toolCalls).toBe(1);
    expect(reply.text).toContain('Meeting project');
    expect(reply.text).toContain('*📅 Acara terjadwal*');
  });
  it('lists only tasks when the user asks specifically for tasks', async () => {
    const client = { isConfigured: true, create: vi.fn()
      .mockResolvedValueOnce(classification(intent('task', 'read')))
      .mockResolvedValueOnce({ text: null, toolCalls: [{ type: 'function_call', call_id: 'find', name: 'search_items',
        arguments: JSON.stringify({ query: null, kind: 'task', status: null,
          due_after: null, due_before: null, offset: 0 }) }], usage })
      .mockResolvedValueOnce({ text: '• revisi deck\n• beresin lemari', toolCalls: [], usage }) };
    const search = vi.fn().mockResolvedValue(JSON.stringify({ ok: true, total: 2, items: [
      { id: '5398b270-737a-42b9-b80b-003f66953d90', kind: 'task', title: 'revisi deck', display_state: 'belum_dimulai' },
      { id: '70ac8820-6dbf-49cf-86fe-6464600d5203', kind: 'task', title: 'beresin lemari', display_state: 'selesai' },
    ] }));
    const agenda = vi.fn();
    const agent = new AgentService(client as unknown as ResponsesClient, [
      { definition: { name: 'search_items', type: 'function', description: '', strict: true, parameters: {} }, run: search },
      { definition: { name: 'get_agenda', type: 'function', description: '', strict: true, parameters: {} }, run: agenda },
    ], { isConfigured: false } as MemoriesService,
    { getOrThrow: () => config } as unknown as ConfigService);

    const reply = await agent.respond({ user, preference: null, text: 'tugas gue apa aja' });

    expect(client.create.mock.calls[1][0].tools.map((tool: { name: string }) => tool.name))
      .toEqual(['search_items']);
    expect(search).toHaveBeenCalledWith(expect.objectContaining({ kind: 'task' }), expect.anything());
    expect(agenda).not.toHaveBeenCalled();
    expect(reply.text).toContain('revisi deck');
    expect(reply.text).toContain('beresin lemari');
    expect(reply.text).not.toContain('Bayar air PDAM');
  });
  it('keeps a two-reminder batch open until both activities are created', async () => {
    const twoReminders = { ...intent('reminder', 'create'), actions: [
      { entity: 'reminder', operation: 'create', explicitMutation: true },
      { entity: 'reminder', operation: 'create', explicitMutation: true },
    ] } satisfies Intent;
    const client = { isConfigured: true, create: vi.fn()
      .mockResolvedValueOnce(classification(twoReminders))
      .mockResolvedValueOnce({ text: null, toolCalls: [{ type: 'function_call', call_id: 'power', name: 'create_item',
        arguments: JSON.stringify({ kind: 'reminder', title: 'Bayar listrik', due_at: '2026-09-21T08:00:00+07:00' }) }], usage })
      // Reproduce the production failure: the model tries to finish after the first write.
      .mockResolvedValueOnce({ text: 'Bayar listrik sudah tersimpan.', toolCalls: [], usage })
      .mockResolvedValueOnce({ text: null, toolCalls: [{ type: 'function_call', call_id: 'token', name: 'create_item',
        arguments: JSON.stringify({ kind: 'reminder', title: 'Beli token', due_at: '2026-09-21T09:00:00+07:00' }) }], usage })
      .mockResolvedValueOnce({ text: 'Pengingat Bayar listrik jam 08.00 dan Beli token jam 09.00 sudah tersimpan.', toolCalls: [], usage }) };
    const create = vi.fn(async (args: Record<string, unknown>) => JSON.stringify({
      ok: true, title: args.title, kind: args.kind, due_at: args.due_at,
    }));
    const agent = new AgentService(client as unknown as ResponsesClient,
      [{ definition: { name: 'create_item', type: 'function', description: '', strict: true, parameters: {} }, run: create }],
      { isConfigured: false } as MemoriesService,
      { getOrThrow: () => config } as unknown as ConfigService);

    const reply = await agent.respond({ user, preference: null,
      text: 'ingetin bayar listrik besok jam 8 dan beli token jam 9' });

    expect(create).toHaveBeenCalledTimes(2);
    expect(create.mock.calls.map(([args]) => args.title)).toEqual(['Bayar listrik', 'Beli token']);
    expect(client.create.mock.calls[1][0]).toMatchObject({ parallelToolCalls: true, toolChoice: 'required' });
    expect(client.create.mock.calls[2][0].toolChoice).toBe('required');
    expect(client.create.mock.calls[3][0].input.some((entry: { content?: string }) =>
      entry.content?.includes('1 mutation call(s) are still required'))).toBe(true);
    expect(reply).toMatchObject({
      text: 'Pengingat Bayar listrik jam 08.00 dan Beli token jam 09.00 sudah tersimpan.',
      toolCalls: 2,
    });
  });
  it('updates both reminders when a follow-up corrects both times', async () => {
    const twoUpdates = { ...intent('reminder', 'update'), actions: [
      { entity: 'reminder', operation: 'update', explicitMutation: true },
      { entity: 'reminder', operation: 'update', explicitMutation: true },
    ] } satisfies Intent;
    const client = { isConfigured: true, create: vi.fn()
      .mockResolvedValueOnce(classification(twoUpdates))
      .mockResolvedValueOnce({ text: null, toolCalls: [{ type: 'function_call', call_id: 'find', name: 'search_items', arguments: '{}' }], usage })
      .mockResolvedValueOnce({ text: null, toolCalls: [{ type: 'function_call', call_id: 'power', name: 'update_item',
        arguments: JSON.stringify({ id: 'power', due_at: '2026-09-21T20:00:00+07:00' }) }], usage })
      // Reproduce the follow-up bug: it tries to confirm after only one update.
      .mockResolvedValueOnce({ text: 'Bayar listrik sudah jadi jam 8 malam.', toolCalls: [], usage })
      .mockResolvedValueOnce({ text: null, toolCalls: [{ type: 'function_call', call_id: 'token', name: 'update_item',
        arguments: JSON.stringify({ id: 'token', due_at: '2026-09-21T21:00:00+07:00' }) }], usage })
      .mockResolvedValueOnce({ text: 'Bayar listrik jam 8 malam dan Beli token jam 9 malam sudah diubah.', toolCalls: [], usage }) };
    const search = vi.fn().mockResolvedValue(JSON.stringify({ ok: true, items: [
      { id: 'power', kind: 'reminder', title: 'Bayar listrik' },
      { id: 'token', kind: 'reminder', title: 'Beli token' },
    ] }));
    const update = vi.fn(async (args: Record<string, unknown>) => JSON.stringify({
      ok: true,
      id: args.id,
      kind: 'reminder',
      title: args.id === 'power' ? 'Bayar listrik' : 'Beli token',
      due_at: args.due_at,
    }));
    const agent = new AgentService(client as unknown as ResponsesClient, [
      { definition: { name: 'search_items', type: 'function', description: '', strict: true, parameters: {} }, run: search },
      { definition: { name: 'update_item', type: 'function', description: '', strict: true, parameters: {} }, run: update },
    ], { isConfigured: false } as MemoriesService,
    { getOrThrow: () => config } as unknown as ConfigService);

    const reply = await agent.respond({ user, preference: null, text: 'maksudnya 8 dan 9 malam', history: [
      { role: 'user', content: 'ingetin bayar listrik besok jam 8 dan beli token jam 9' },
      { role: 'assistant', content: 'Bayar listrik jam 8 dan Beli token jam 9 sudah tersimpan.' },
    ] });

    expect(search).toHaveBeenCalledOnce();
    expect(update).toHaveBeenCalledTimes(2);
    expect(update.mock.calls.map(([args]) => [args.id, args.due_at])).toEqual([
      ['power', '2026-09-21T20:00:00+07:00'],
      ['token', '2026-09-21T21:00:00+07:00'],
    ]);
    expect(reply.toolCalls).toBe(3);
    expect(reply.text).toContain('pengingat “Bayar listrik” sudah aku ubah');
    expect(reply.text).toContain('pukul 20.00');
    expect(reply.text).toContain('pengingat “Beli token” sudah aku ubah');
    expect(reply.text).toContain('pukul 21.00');
  });
  it('forces a fresh lookup before moving an in-progress task back to todo', async () => {
    const client = { isConfigured: true, create: vi.fn()
      .mockResolvedValueOnce(classification(intent('task', 'update')))
      .mockResolvedValueOnce({ text: null, toolCalls: [{ type: 'function_call', call_id: 'find', name: 'search_items',
        arguments: JSON.stringify({ query: 'Audit invoice', kind: 'task', status: null,
          due_after: null, due_before: null, offset: 0 }) }], usage })
      .mockResolvedValueOnce({ text: null, toolCalls: [{ type: 'function_call', call_id: 'move', name: 'update_item',
        arguments: JSON.stringify({ id: 'a2b3c873-fe23-4cb5-9497-93dc698bb2e1', status: 'active' }) }], usage })
      .mockResolvedValueOnce({ text: 'Tugas Audit invoice sudah dipindahkan ke belum mulai.', toolCalls: [], usage }) };
    const search = vi.fn().mockResolvedValue(JSON.stringify({ ok: true, total: 1, items: [{
      id: 'a2b3c873-fe23-4cb5-9497-93dc698bb2e1', kind: 'task', status: 'in_progress', title: 'Audit invoice',
    }] }));
    const update = vi.fn().mockResolvedValue(JSON.stringify({ ok: true,
      id: 'a2b3c873-fe23-4cb5-9497-93dc698bb2e1', kind: 'task', status: 'active', title: 'Audit invoice' }));
    const agent = new AgentService(client as unknown as ResponsesClient, [
      { definition: { name: 'search_items', type: 'function', description: '', strict: true, parameters: {} }, run: search },
      { definition: { name: 'update_item', type: 'function', description: '', strict: true, parameters: {} }, run: update },
    ], { isConfigured: false } as MemoriesService,
    { getOrThrow: () => config } as unknown as ConfigService);

    const reply = await agent.respond({ user, preference: null,
      text: 'ubah audit invoice jadi belum mulai atau todo' });

    expect(client.create.mock.calls[1][0].tools.map((tool: { name: string }) => tool.name))
      .toEqual(['search_items']);
    expect(client.create.mock.calls[1][0].toolChoice).toBe('required');
    expect(search).toHaveBeenCalledWith(expect.objectContaining({
      query: 'Audit invoice', kind: 'task', status: null,
    }), expect.anything());
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ status: 'active' }), expect.anything());
    expect(reply.text).toBe('*📌 Tugas diperbarui*\n\n📄 Oke, tugas “Audit invoice” sudah aku ubah dengan status belum mulai.');
  });
  it('routes "udah kelar" through lookup and complete_item', async () => {
    const client = { isConfigured: true, create: vi.fn()
      .mockResolvedValueOnce(classification(intent('task', 'complete')))
      .mockResolvedValueOnce({ text: null, toolCalls: [{ type: 'function_call', call_id: 'find', name: 'search_items',
        arguments: JSON.stringify({ query: 'revisi deck', kind: 'task', status: null,
          due_after: null, due_before: null, offset: 0 }) }], usage })
      .mockResolvedValueOnce({ text: null, toolCalls: [{ type: 'function_call', call_id: 'done', name: 'complete_item',
        arguments: JSON.stringify({ id: '5398b270-737a-42b9-b80b-003f66953d90' }) }], usage })
      .mockResolvedValueOnce({ text: 'Tugas revisi deck sudah ditandai selesai.', toolCalls: [], usage }) };
    const search = vi.fn().mockResolvedValue(JSON.stringify({ ok: true, total: 1, items: [{
      id: '5398b270-737a-42b9-b80b-003f66953d90', kind: 'task', status: 'in_progress', title: 'revisi deck',
    }] }));
    const complete = vi.fn().mockResolvedValue(JSON.stringify({ ok: true,
      id: '5398b270-737a-42b9-b80b-003f66953d90', kind: 'task', status: 'done', title: 'revisi deck',
      completed_at: '2026-09-20T16:53:22.894Z' }));
    const agent = new AgentService(client as unknown as ResponsesClient, [
      { definition: { name: 'search_items', type: 'function', description: '', strict: true, parameters: {} }, run: search },
      { definition: { name: 'complete_item', type: 'function', description: '', strict: true, parameters: {} }, run: complete },
    ], { isConfigured: false } as MemoriesService,
    { getOrThrow: () => config } as unknown as ConfigService);

    const reply = await agent.respond({ user, preference: null, text: 'revisi deck udah kelar' });

    expect(client.create.mock.calls[1][0].tools.map((tool: { name: string }) => tool.name))
      .toEqual(['search_items']);
    expect(search).toHaveBeenCalledOnce();
    expect(complete).toHaveBeenCalledWith(expect.objectContaining({
      id: '5398b270-737a-42b9-b80b-003f66953d90',
    }), expect.anything());
    expect(reply.text).toMatch(/^\*✅ Tugas selesai\*\n\n📄 Oke, tugas “revisi deck” sudah aku tandai selesai/);
  });
  it('does not leak a previously discussed task into a completion receipt', async () => {
    const wardrobeId = '70ac8820-6dbf-49cf-86fe-6464600d5203';
    const client = { isConfigured: true, create: vi.fn()
      .mockResolvedValueOnce(classification(intent('task', 'complete')))
      .mockResolvedValueOnce({ text: null, toolCalls: [{ type: 'function_call', call_id: 'find', name: 'search_items',
        arguments: JSON.stringify({ query: 'beresin lemari', kind: 'task', status: null,
          due_after: null, due_before: null, offset: 0 }) }], usage })
      .mockResolvedValueOnce({ text: null, toolCalls: [{ type: 'function_call', call_id: 'done', name: 'complete_item',
        arguments: JSON.stringify({ id: wardrobeId }) }], usage })
      // Exact production failure: a prior task is appended despite no update_item call.
      .mockResolvedValueOnce({ text: 'Revisi deck jadi todo, dan beresin lemari selesai.', toolCalls: [], usage }) };
    const search = vi.fn().mockResolvedValue(JSON.stringify({ ok: true, total: 1, items: [{
      id: wardrobeId, kind: 'task', status: 'active', title: 'beresin lemari',
      due_at: '2026-09-25T00:00:00+07:00',
    }] }));
    const complete = vi.fn().mockResolvedValue(JSON.stringify({ ok: true,
      id: wardrobeId, kind: 'task', status: 'done', title: 'beresin lemari',
      due_at: '2026-09-25T00:00:00+07:00', completed_at: '2026-09-21T01:16:26+07:00' }));
    const agent = new AgentService(client as unknown as ResponsesClient, [
      { definition: { name: 'search_items', type: 'function', description: '', strict: true, parameters: {} }, run: search },
      { definition: { name: 'complete_item', type: 'function', description: '', strict: true, parameters: {} }, run: complete },
    ], { isConfigured: false } as MemoriesService,
    { getOrThrow: () => config } as unknown as ConfigService);

    const reply = await agent.respond({ user, preference: null, text: 'tandai selesai', history: [
      { role: 'assistant', content: 'Yang deadline 25 September adalah beresin lemari. Mau aku tandai selesai?' },
    ] });

    expect(complete).toHaveBeenCalledOnce();
    expect(reply.text).toContain('beresin lemari');
    expect(reply.text).toContain('selesai');
    expect(reply.text).not.toContain('Revisi deck');
    // The task's own deadline may be named; the earlier chat about it may not.
    expect(reply.text).toContain('(tenggat Jumat, 25 September');
  });
  it('keeps a two-reminder delete open until both listed reminders are deleted', async () => {
    const twoDeletes = { ...intent('reminder', 'delete'), actions: [
      { entity: 'reminder', operation: 'delete', explicitMutation: true },
      { entity: 'reminder', operation: 'delete', explicitMutation: true },
    ] } satisfies Intent;
    const client = { isConfigured: true, create: vi.fn()
      .mockResolvedValueOnce(classification(twoDeletes))
      .mockResolvedValueOnce({ text: null, toolCalls: [{ type: 'function_call', call_id: 'find', name: 'search_items', arguments: '{}' }], usage })
      .mockResolvedValueOnce({ text: null, toolCalls: [{ type: 'function_call', call_id: 'early', name: 'delete_item', arguments: '{"id":"water-early"}' }], usage })
      // Reproduce the production failure: the model tries to finish after deleting only one.
      .mockResolvedValueOnce({ text: 'Bayar air PDAM telah dihapus.', toolCalls: [], usage })
      .mockResolvedValueOnce({ text: null, toolCalls: [{ type: 'function_call', call_id: 'late', name: 'delete_item', arguments: '{"id":"water-late"}' }], usage })
      .mockResolvedValueOnce({ text: 'Kedua pengingat Bayar air PDAM telah dihapus.', toolCalls: [], usage }) };
    const search = vi.fn().mockResolvedValue(JSON.stringify({ ok: true, total: 2, items: [
      { id: 'water-early', kind: 'reminder', title: 'Bayar air PDAM 01.30' },
      { id: 'water-late', kind: 'reminder', title: 'Bayar air PDAM 08.30' },
    ] }));
    const remove = vi.fn(async (args: Record<string, unknown>) => JSON.stringify({ ok: true, id: args.id }));
    const agent = new AgentService(client as unknown as ResponsesClient, [
      { definition: { name: 'search_items', type: 'function', description: '', strict: true, parameters: {} }, run: search },
      { definition: { name: 'delete_item', type: 'function', description: '', strict: true, parameters: {} }, run: remove },
    ], { isConfigured: false } as MemoriesService,
    { getOrThrow: () => config } as unknown as ConfigService);

    const reply = await agent.respond({ user, preference: null, text: 'hapus aja keduanya', history: [
      { role: 'user', content: 'kapan bayar air?' },
      { role: 'assistant', content: 'Ketemu 2 yang cocok.\n• Bayar air PDAM — 23 Sep 2026, 01.30\n• Bayar air PDAM — 23 Sep 2026, 08.30' },
    ] });

    expect(search).toHaveBeenCalledOnce();
    expect(remove).toHaveBeenCalledTimes(2);
    expect(remove.mock.calls.map(([args]) => args.id)).toEqual(['water-early', 'water-late']);
    expect(client.create.mock.calls[3][0].input.some((entry: { content?: string }) =>
      entry.content?.includes('1 mutation call(s) are still required'))).toBe(true);
    expect(reply.toolCalls).toBe(3);
    expect(reply.text).toContain('Bayar air PDAM 01.30');
    expect(reply.text).toContain('Bayar air PDAM 08.30');
  });
  it('preserves a direct participant answer after a broad schedule search', async () => {
    const client = { isConfigured: true, create: vi.fn()
      .mockResolvedValueOnce(classification({ ...intent('reminder', 'read'), readMode: 'detail' }))
      .mockResolvedValueOnce({ text: null, toolCalls: [{ type: 'function_call', call_id: 'find', name: 'search_items', arguments: '{}' }], usage })
      .mockResolvedValueOnce({ text: 'Sama anak kantor, di Sudirman.', toolCalls: [], usage }) };
    const search = vi.fn().mockResolvedValue(JSON.stringify({ ok: true, total: 2, items: [
      { id: '1', title: 'Minum vitamin', kind: 'reminder' },
      { id: '2', title: 'Meeting famget', kind: 'reminder', body: 'Meeting offline di Sudirman dengan anak kantor' },
    ] }));
    const agent = new AgentService(client as unknown as ResponsesClient,
      [{ definition: { name: 'search_items', type: 'function', description: '', strict: true, parameters: {} }, run: search }],
      { isConfigured: false } as MemoriesService,
      { getOrThrow: () => config } as unknown as ConfigService);
    const reply = await agent.respond({ user, preference: null, text: 'meeting sama siapa?', history: [
      { role: 'user', content: 'besok ada meeting?' },
      { role: 'assistant', content: 'Ada Meeting famget besok jam 13.00.' },
    ] });
    expect(reply.text).toBe('Sama anak kantor, di Sudirman.');
    expect(client.create).toHaveBeenCalledTimes(3);
    expect(search).toHaveBeenCalledOnce();
  });
  it('recovers a task create when "jm 17" completes a pending deadline after router failure', async () => {
    const client = { isConfigured: true, create: vi.fn()
      .mockResolvedValueOnce(classification({}))
      .mockResolvedValueOnce({ text: null, toolCalls: [{ type: 'function_call', call_id: 'create', name: 'create_item',
        arguments: JSON.stringify({ kind: 'task', title: 'URGENT: Kirim proposal', due_at: '2026-09-25T17:00:00+07:00' }) }], usage })
      .mockResolvedValueOnce({ text: 'Tugas “URGENT: Kirim proposal” sudah disimpan untuk Jumat pukul 17.00.', toolCalls: [], usage }) };
    const create = vi.fn().mockResolvedValue(JSON.stringify({ ok: true, kind: 'task',
      title: 'URGENT: Kirim proposal', due_at: '2026-09-25T17:00:00+07:00' }));
    const agent = new AgentService(client as unknown as ResponsesClient,
      [{ definition: { name: 'create_item', type: 'function', description: '', strict: true, parameters: {} }, run: create }],
      { isConfigured: false } as MemoriesService,
      { getOrThrow: () => config } as unknown as ConfigService);
    const now = new Date('2026-09-20T12:56:56.631Z');
    const pending = 'Mau aku simpan sebagai tugas "URGENT: Kirim proposal" dengan deadline Jumat siang jam berapa tepatnya?';

    const reply = await agent.respond({ user, preference: null, now, text: 'jm 17', history: [
      { role: 'user', content: 'catet tugas URGENT buat kirim proposal Jumat siang' },
      { role: 'assistant', content: pending },
    ], conversationState: { version: 1, at: '2026-09-20T12:55:45.040Z',
      actions: [], pendingQuestion: pending, results: [], successfulMutations: [] } });

    const routed = JSON.parse(client.create.mock.calls[0][0].input[1].content as string);
    expect(routed.message).toBe('jam 17');
    expect(create).toHaveBeenCalledOnce();
    expect(reply.text).toContain('URGENT: Kirim proposal');
    expect(reply.conversationState?.successfulMutations).toEqual(['create_item']);
  });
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
  it('acknowledges thanks after an optional offer without using any product tool', async () => {
    const { agent, client, save } = build({ ...intent('reminder', 'read'),
      conversation: 'acknowledgement' }, [
      { text: 'Sama-sama.', toolCalls: [], usage },
    ]);
    const now = new Date();
    const offer = 'Jadwalnya 25 September pukul 09:00. Mau aku tambahkan tanggal berakhirnya atau ubah jamnya?';
    const reply = await agent.respond({ user, preference: null, now, text: 'oke makasih',
      history: [{ role: 'user', content: 'Bayar kartu kredit kapan?' },
        { role: 'assistant', content: offer }],
      conversationState: { version: 1, at: now.toISOString(),
        actions: intent('reminder', 'read').actions, pendingQuestion: offer, results: [] },
    });
    expect(reply.text).toBe('Sama-sama.');
    expect(reply.toolCalls).toBe(0);
    expect(save).not.toHaveBeenCalled();
    expect(client.create.mock.calls[1][0].tools).toEqual([]);
    expect(reply.conversationState?.actions).toEqual([]);
    expect(reply.conversationState?.pendingQuestion).toBeNull();
  });
  it('rejects false success on the tool-free clarification path', async () => {
    const { agent, save } = build({ ...intent('reminder', 'create'), needsClarification: true }, [
      { text: 'Jam 10 pagi telah tersimpan sebagai acara.', toolCalls: [], usage },
    ]);
    const reply = await agent.respond({ user, preference: null, text: 'jam 10 pagi ya', history: [
      { role: 'user', content: 'ingetin minggu depan ada meeting online, ini linknya https://meet.jit.si/nvpmeet' },
      { role: 'assistant', content: 'Hari apa dan jam berapa? Link meetingnya tetap aku pakai.' },
    ] });
    expect(reply.toolCalls).toBe(0);
    expect(save).not.toHaveBeenCalled();
    expect(reply.text).not.toContain('tersimpan');
    expect(reply.text).toContain('tanggal');
  });
  it('does not accept success when the model skips a required mutation tool', async () => {
    const { agent, save } = build(intent('reminder', 'create'), [
      { text: 'Meeting online sudah dibuat sebagai pengingat.', toolCalls: [], usage },
      { text: 'Meeting online sudah dibuat sebagai pengingat.', toolCalls: [], usage },
    ]);
    const reply = await agent.respond({ user, preference: null, text: 'ingetin Senin depan jam 10 meeting online' });
    expect(save).not.toHaveBeenCalled();
    expect(reply.text).toContain('Belum ada');
    expect(reply.text).not.toContain('sudah dibuat');
  });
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
  it('searches stored items when the AI classifies a link lookup as read', async () => {
    const client = { isConfigured: true, create: vi.fn()
      .mockResolvedValueOnce(classification({ ...intent('reminder', 'read'), readMode: 'detail' }))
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
  it.each([['Oke', ''], ['Sip, makasih', 'Oke.']])('treats %s after a completed reply as closure before routing', async (text, expected) => {
    const { agent, client, save } = build(intent('reminder', 'create'), []);
    const reply = await agent.respond({ user, preference: null, text,
      history: [{ role: 'assistant', content: 'Pengingat Akte Kelahiran sudah dibuat untuk besok jam 12.' }] });
    expect(reply).toMatchObject({ text: expected, model: 'deterministic', toolCalls: 0 });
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

describe('withImperativeCapture', () => {
  const base = { scope: 'in_scope', confidence: 0.9, needsClarification: false, conversation: 'none', effort: 'simple',
    needsMemory: false, hasOutOfScopePart: false, allResults: false, readMode: 'none', requestedLimit: null,
    dueAfter: null, dueBefore: null, timePreset: 'none', mutationDatePreset: 'none' };
  const raw = { ...base, actions: [{ entity: 'reminder', operation: 'create', explicitMutation: false }] };
  it('accepts a plain reminder command the router under-flagged', () => {
    expect(acceptedIntent(withImperativeCapture(raw, 'ingetin besok jam 9 pagi bayar listrik')).scope).toBe('in_scope');
  });
  it('leaves past-time wording to the router', () => {
    expect(acceptedIntent(withImperativeCapture(raw, 'ingetin tadi jam 8 bayar parkir')).scope).toBe('unclear');
  });
  it('keeps negated wording unclear', () => {
    expect(acceptedIntent(withImperativeCapture(raw, 'jangan ingetin aku soal arisan')).scope).toBe('unclear');
  });
});
