import { describe, expect, it } from 'vitest';
import type { Intent } from './semantic-router.js';
import { stateFromEvidence, type ToolEvidence } from './turn-evidence.js';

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
};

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
});
