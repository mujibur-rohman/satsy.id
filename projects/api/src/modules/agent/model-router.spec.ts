import type { AgentConfig } from '../../config/configuration.js';
import { routeFor } from './model-router.js';

const config = {
  degradedModel: 'gpt-4o-mini',
  complexModel: 'gpt-5.6-sol',
  simpleTurnEffort: 'minimal',
  complexTurnEffort: 'low',
} as AgentConfig;

describe('model routing', () => {
  /**
   * The regression this file exists for now.
   *
   * Routing used to pick between the cheap and the capable model per turn, and
   * `answersQuestion` fires whenever satsy's own previous reply ended in "?".
   * A user who resent the same sentence therefore alternated models: flat,
   * in-character, flat, in-character — read as "the persona keeps changing"
   * because from the outside that is exactly what it was.
   *
   * Every reply a user reads now comes from one model. What varies is effort.
   */
  it('never changes model between turns of the same conversation', () => {
    const turns = [
      routeFor('ingetin besok jam 9 bayar listrik', config),
      routeFor('ingetin besok jam 9 bayar listrik', config, {
        answersQuestion: true,
      }),
      routeFor('tugas apa aja minggu ini?', config),
      routeFor('x'.repeat(200), config),
      routeFor('ini apa', config, { hasMedia: true }),
    ];

    expect(new Set(turns.map((turn) => turn.model))).toEqual(
      new Set(['gpt-5.6-sol']),
    );
  });

  /**
   * Which levels exist is a property of the model, and the model id is an env
   * var: `minimal` is a `gpt-5.6-sol` value that `gpt-5.6-luna` rejects with a
   * 400, offering `none` instead. Choosing one here would break every turn the
   * next time someone edits `OPENAI_MODEL_COMPLEX`.
   */
  it('takes both effort levels from config rather than naming them itself', () => {
    const luna = {
      ...config,
      complexModel: 'gpt-5.6-luna',
      simpleTurnEffort: 'none',
      complexTurnEffort: 'medium',
    } as AgentConfig;

    expect(routeFor('ingetin besok jam 9', luna).reasoningEffort).toBe('none');
    expect(
      routeFor('jam 9', luna, { answersQuestion: true }).reasoningEffort,
    ).toBe('medium');
  });

  it('spends less thinking on plain filing than on a question', () => {
    expect(routeFor('ingetin besok jam 9 bayar listrik', config)).toEqual({
      model: 'gpt-5.6-sol',
      reasoningEffort: 'minimal',
    });

    for (const options of [
      { answersQuestion: true },
      { hasMedia: true },
    ] as const) {
      expect(routeFor('jam 9', config, options).reasoningEffort).toBe('low');
    }

    expect(routeFor('tugas apa aja minggu ini?', config).reasoningEffort).toBe(
      'low',
    );
    expect(routeFor('x'.repeat(200), config).reasoningEffort).toBe('low');
  });

  /**
   * The one surviving caller of the cheap model: the fair-use downgrade past
   * the monthly turn budget (F11 §5). A flat reply there is the intended
   * trade, not a bug — but the temperature still has to be pinned, because
   * that model defaults to 1.0 and is where the wording wandered most.
   */
  it('keeps the cheap model only for the fair-use downgrade, at a fixed temperature', () => {
    expect(routeFor('ingetin besok jam 9', config, { degraded: true })).toEqual(
      { model: 'gpt-4o-mini', temperature: 0.2 },
    );
  });

  it('never sends a temperature to a reasoning model', () => {
    for (const options of [
      {},
      { answersQuestion: true },
      { hasMedia: true },
    ] as const) {
      expect(routeFor('jam 9', config, options).temperature).toBeUndefined();
    }
  });
});
