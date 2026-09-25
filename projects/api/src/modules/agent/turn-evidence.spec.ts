import { describe, expect, it } from 'vitest';
import type { Intent } from './semantic-router.js';
import { replyIssues, stateFromEvidence, type ToolEvidence } from './turn-evidence.js';

const createTaskIntent: Intent = {
  scope: 'in_scope',
  confidence: 1,
  actions: [{ entity: 'task', operation: 'create', explicitMutation: true }],
  needsClarification: false,
  conversation: 'none',
  effort: 'simple',
  needsMemory: false,
  hasOutOfScopePart: false,
  allResults: false,
  readMode: 'none',
  requestedLimit: null,
  dueAfter: null,
  dueBefore: null,
  timePreset: 'none',
  mutationDatePreset: 'none',
};

describe('replies when a mutation is unfinished', () => {
  const intent: Intent = {
    ...createTaskIntent,
    actions: [{ entity: 'event', operation: 'create', explicitMutation: true }],
  };
  const evidence: ToolEvidence[] = [{
    name: 'create_item', args: { kind: 'event', title: 'Meeting sama client' },
    result: { ok: false, reason: 'Waktu mulai acara wajib diisi.' },
  }];

  it.each([
    'Meeting sama client besok jam berapa?',
    'Acaranya belum tersimpan. Besok jam berapa?',
    'Acaranya belum berhasil aku simpan.',
    'I could not save the event. What time is the meeting tomorrow?',
    'Mau aku simpan sebagai acara? Jam berapa mulainya?',
  ])('accepts clarification or an honest failure: %s', (text) => {
    expect(replyIssues(intent, evidence, text)).toEqual([]);
    expect(replyIssues(intent, [], text)).toEqual([]);
  });

  it.each([
    'Meeting sama client sudah aku buat. Mau tambah lokasi?',
    'Siap, aku buat acara Meeting sama client. Ada lagi?',
    'Meeting sudah aku buat. Pengingatnya belum tersimpan.',
    'Meeting sudah aku buat, tapi pengingatnya belum tersimpan.',
    'I have saved the meeting. What else?',
    'Siap, beres.',
    'Siap, beres. Ada lagi?',
  ])('still rejects unverified confirmations: %s', (text) => {
    expect(replyIssues(intent, evidence, text).length).toBeGreaterThan(0);
  });
});

describe('stateFromEvidence', () => {
  it('records successful mutations for duplicate-write protection', () => {
    const evidence: ToolEvidence[] = [
      {
        name: 'create_item',
        args: { kind: 'task', title: 'beresin lemari' },
        result: { ok: true, kind: 'task', title: 'beresin lemari' },
      },
    ];

    const state = stateFromEvidence(
      createTaskIntent,
      evidence,
      'Udah aku simpan tugas "beresin lemari".',
      new Date('2026-09-20T12:32:56.961Z'),
    );

    expect(state.successfulMutations).toEqual(['create_item']);
    expect(state.pendingQuestion).toBeNull();
  });

  it('does not report read tools as successful mutations', () => {
    const evidence: ToolEvidence[] = [
      {
        name: 'search_items',
        args: { query: 'lemari' },
        result: { ok: true, items: [] },
      },
    ];

    const state = stateFromEvidence(
      { ...createTaskIntent, actions: [], readMode: 'list' },
      evidence,
      'Tugas mana yang kamu maksud?',
      new Date('2026-09-20T12:32:56.961Z'),
    );

    expect(state.successfulMutations).toEqual([]);
    expect(state.pendingQuestion).toBe('Tugas mana yang kamu maksud?');
  });

  it('does not report an idempotent replay as another mutation', () => {
    const state = stateFromEvidence(
      createTaskIntent,
      [{
        name: 'create_item',
        args: { kind: 'task', title: 'beresin lemari' },
        result: { ok: true, deduplicated: true, kind: 'task', title: 'beresin lemari' },
      }],
      'Tugasnya sudah ada.',
      new Date('2026-09-20T12:32:56.961Z'),
    );

    expect(state.successfulMutations).toEqual([]);
  });

  it('keeps an AI clarification pending even when prose follows its question mark', () => {
    const text = 'Tanggal dan waktunya bertentangan. Tanggal serta jam yang benar yang mana? Pilih nilai yang tepat.';
    const state = stateFromEvidence(
      { ...createTaskIntent, scope: 'unclear', actions: [], needsClarification: true },
      [],
      text,
      new Date('2026-09-21T11:01:49.545Z'),
    );

    expect(state.pendingQuestion).toBe(text);
  });

  it('keeps an in-scope ambiguity question pending when a final instruction follows it', () => {
    const text = 'Ada dua acara yang cocok. Mau ubah keduanya? Beri tahu aku pilihanmu.';
    const state = stateFromEvidence(
      { ...createTaskIntent, actions: [{ entity: 'event', operation: 'update', explicitMutation: true }] },
      [],
      text,
      new Date('2026-09-21T13:22:26.473Z'),
    );

    expect(state.pendingQuestion).toBe(text);
  });

  it('persists a structured pending event-conflict decision', () => {
    const state = stateFromEvidence(
      { ...createTaskIntent, actions: [{ entity: 'event', operation: 'create', explicitMutation: true }] },
      [{
        name: 'create_item',
        args: { kind: 'event', title: 'Meeting BOD' },
        result: { ok: false, code: 'event_conflict_confirmation_required' },
      }],
      '“Meeting BOD” bentrok dengan “Meeting Tim”. Tetap buat acaranya?',
      new Date('2026-09-21T08:04:00Z'),
    );

    expect(state.pendingConfirmation).toEqual({
      type: 'event_conflict',
      tool: 'create_item',
    });
    expect(state.pendingQuestion).toBe(
      '“Meeting BOD” bentrok dengan “Meeting Tim”. Tetap buat acaranya?',
    );
  });
});
