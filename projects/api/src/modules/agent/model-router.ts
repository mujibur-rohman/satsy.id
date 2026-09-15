import type {
  AgentConfig,
  ReasoningEffort,
} from '../../config/configuration.js';

export interface Route {
  model: string;
  /** Omitted for models that do not reason — `gpt-4o-mini` is not one (§2). */
  reasoningEffort?: ReasoningEffort;
  /**
   * Only sent to non-reasoning models, which is the one place it is accepted
   * and also the one place it is needed.
   */
  temperature?: number;
}

/** Above this, a message is doing more than filing one thing. */
const SHORT_MESSAGE_CHARS = 180;

/**
 * Which model answers, and how hard it thinks.
 *
 * This used to switch *models* on the same heuristic, and that turned out to
 * be the largest single source of "satsy sounds like a different bot every
 * message". The trigger fires mid-conversation: `answersQuestion` is true
 * whenever satsy's previous reply ended in "?", so a user who resends the same
 * sentence flips between the cheap and the capable model on alternating turns.
 * The cheap one cannot hold a persona block against 200 lines of developer
 * instructions, so every other reply came back flat and pronoun-less while the
 * ones in between were fully in character.
 *
 * So the model no longer moves. Every reply a user reads comes from
 * `complexModel`, and the heuristic now picks only reasoning effort, which
 * changes cost without changing voice: plain filing gets the cheaper level,
 * anything that has to reconstruct context gets the dearer one.
 *
 * Both levels come from config rather than from here, because which levels
 * exist is a property of the model and the model id is an env var. `minimal`
 * is a `gpt-5.6-sol` value; point `OPENAI_MODEL_COMPLEX` at `gpt-5.6-luna`
 * and the same request comes back 400 with `none` offered in its place.
 *
 * `degradedModel` exists for exactly one caller: `degraded`, the fair-use
 * downgrade past the monthly turn budget (F11 §5). That path knowingly trades
 * voice for cost, and it is the only path where a flat reply is the intended
 * outcome rather than a bug.
 *
 * Note that routing still has a cost of its own — prompt caches are per model,
 * so the degraded path writes a second cache entry (§1).
 */
export function routeFor(
  text: string,
  config: AgentConfig,
  options: {
    hasMedia?: boolean;
    answersQuestion?: boolean;
    degraded?: boolean;
    /** The semantic router's judgement; when given, the text heuristic is skipped. */
    simple?: boolean;
  } = {},
): Route {
  if (options.degraded) {
    // The cheap model defaults to temperature 1.0, which is why the same
    // message could come back three different ways. It is not a reasoning
    // model, so this is both accepted and useful here.
    return { model: config.degradedModel, temperature: 0.2 };
  }

  const looksSimple = options.simple ??
    (!options.hasMedia &&
    !options.answersQuestion &&
    text.length <= SHORT_MESSAGE_CHARS &&
    !text.includes('?'));

  return {
    model: config.complexModel,
    reasoningEffort: looksSimple
      ? config.simpleTurnEffort
      : config.complexTurnEffort,
  };
}
