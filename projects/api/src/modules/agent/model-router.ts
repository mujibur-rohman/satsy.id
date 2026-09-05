import type { AgentConfig } from '../../config/configuration.js';

export interface Route {
  model: string;
  /** Omitted for models that do not reason — `gpt-4o-mini` is not one (§2). */
  reasoningEffort?: 'low';
}

/** Above this, a message is doing more than filing one thing. */
const SHORT_MESSAGE_CHARS = 180;

/**
 * 04-desain-ai-agent.md §1: the cheap model handles the ~70% of turns that are
 * plain CRUD, the expensive one handles the rest.
 *
 * The heuristic the doc suggests, rather than a classification call in front:
 * a short message with no attachment and no question mark is almost always
 * CRUD, and a whole extra request to find that out costs more than the
 * occasional misroute.
 *
 * Note that routing has a cost of its own — prompt caches are per model, so
 * every switch writes a second cache entry (§1).
 */
export function routeFor(
  text: string,
  config: AgentConfig,
  options: { hasMedia?: boolean } = {},
): Route {
  const looksSimple =
    !options.hasMedia &&
    text.length <= SHORT_MESSAGE_CHARS &&
    !text.includes('?');

  return looksSimple
    ? { model: config.simpleModel }
    : { model: config.complexModel, reasoningEffort: 'low' };
}
