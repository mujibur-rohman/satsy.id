import { describe, expect, it } from 'vitest';
import type { Intent } from './semantic-router.js';
import { itemCreateReceipt, permitsCall, replyIssues, stateFromEvidence, type ToolEvidence } from './turn-evidence.js';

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

describe('itemCreateReceipt target card (G4/G5)', () => {
  it('shows compact time, location, link, and the conflict insight from stored data', () => {
    const evidence = [{ name: 'create_item', args: {}, result: {
      ok: true, kind: 'event', title: 'Meeting vendor', body: 'Lokasi: Zoom https://zoom.us/j/123',
      due_at: '2026-10-23T15:00:00+07:00', ends_at: '2026-10-23T16:00:00+07:00', all_day: false,
      conflicts: [{ title: 'Standup tim', due_at: '2026-10-23T15:30:00+07:00', ends_at: '2026-10-23T16:00:00+07:00' }],
    } }];
    expect(itemCreateReceipt(evidence as never, false, 'Asia/Jakarta', 'ramah', new Date('2026-10-22T03:00:00Z'))).toBe(
      '*📅 Acara terjadwal*\n\nMeeting vendor\n🗓️ Besok, Jumat 23 Okt · 15.00–16.00\n📍 Zoom\n🔗 Tautan\nhttps://zoom.us/j/123\n\n💡 Bentrok dengan “Standup tim” (15.30).',
    );
  });
});

describe('permitsCall kind change', () => {
  it('lets update_item turn a just-created reminder into a task', () => {
    const intent = { scope: 'in_scope', confidence: 0.9, needsClarification: false, conversation: 'none', effort: 'simple',
      needsMemory: false, hasOutOfScopePart: false, allResults: false, readMode: 'none', requestedLimit: null,
      dueAfter: null, dueBefore: null, timePreset: 'none', mutationDatePreset: 'none',
      actions: [{ entity: 'task', operation: 'update', explicitMutation: true }] };
    const evidence = [{ name: 'search_items', args: {}, result: { ok: true, items: [{ id: 'r1', kind: 'reminder', title: 'Bayar listrik' }] } }];
    expect(permitsCall(intent as never, 'update_item', { id: 'r1', kind: 'task' }, evidence as never)).toBe(true);
    expect(permitsCall(intent as never, 'update_item', { id: 'r1', kind: 'note' }, evidence as never)).toBe(false);
  });
});
