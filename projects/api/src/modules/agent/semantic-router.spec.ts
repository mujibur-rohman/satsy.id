import { describe, expect, it, vi } from 'vitest';
import { acceptedIntent, allowedTools, classify, cohort, divergenceOf, ROUTER_INSTRUCTIONS, ROUTER_VERSION, type Intent } from './semantic-router.js';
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
  allResults: false, readMode: operation === 'read' ? 'list' : 'none', requestedLimit: null, actions: [{ entity, operation, explicitMutation: !['read', 'download', 'explain'].includes(operation) }],
});
const classification = (value: unknown) => ({ text: null, refusal: null, usage,
  toolCalls: [{ type: 'function_call', call_id: 'route', name: 'classify_intent', arguments: JSON.stringify(value) }] });
const evidence = (name: string, result: Record<string, unknown>, args = {}): ToolEvidence => ({ name, result, args });

describe('semantic routing contract', () => {
  it('routes starting existing work as a task update rather than task creation', () => {
    expect(ROUTER_VERSION).toContain('entity-scoped-lists');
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
    expect(ROUTER_INSTRUCTIONS).toContain('"tambahin tag revisi di task revisi deck"');
    expect(ROUTER_INSTRUCTIONS).toContain('can NEVER be a read, create, or memory action');
    expect([...allowedTools(intent('task', 'update'))]).toEqual([
      'search_items', 'update_item',
    ]);
    expect(allowedTools(intent('task', 'update')).has('create_item')).toBe(false);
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
  it('routes document transformations through file lookup and the PDF job tool', () => {
    const pdfIntent = intent('document', 'transform');
    expect([...allowedTools(pdfIntent)]).toEqual(['search_files', 'create_document_job']);
    const found = [evidence('search_files', { ok: true, files: [{ id: 'file-1' }, { id: 'file-2' }] })];
    expect(permitsCall(pdfIntent, 'create_document_job', { input_ids: ['file-1', 'file-2'] }, found)).toBe(true);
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
    expect(reply.text).toBe('Oke, tugas “Audit invoice” sudah aku ubah dengan status belum mulai.');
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
    expect(reply.text).toBe('Oke, tugas “revisi deck” sudah aku tandai selesai.');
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
    expect(reply.text).not.toContain('25 September');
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
