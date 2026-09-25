import type { User } from '../../../database/entities/index.js';
import type { ToolDefinition } from '../responses-client.js';

export interface ToolContext {
  user: User;
  now: Date;
  /**
   * The inbound message this turn is answering, when there is one — a
   * scheduled turn has none. It is what gives an item its provenance, and
   * what lets a photo end up attached to the reminder it produced (F02 §9).
   */
  messageId?: string;
  /** The user explicitly accepted the pending event-overlap warning. */
  allowEventConflict?: boolean;
  /** Queue a validated file id for durable delivery after this turn commits. */
  attachFile?: (id: string) => void;
  /** Only the direct pending-link flow may authorize this URL for storage. */
  pendingLink?: string;
}

/**
 * The ordered tool list, injected as one dependency.
 *
 * A token rather than seven constructor arguments, because the order is the
 * thing that matters: it is part of the cached prompt prefix, so it is
 * declared once, in a fixed array, where it can be seen.
 */
export const AGENT_TOOLS = Symbol('AGENT_TOOLS');

export interface AgentTool {
  readonly definition: ToolDefinition;
  /**
   * Returns what the model should see. A failure is described here rather
   * than thrown: §5 requires a `function_call_output` either way, and leaving
   * one out confuses the model into a strange reply.
   */
  run(args: Record<string, unknown>, context: ToolContext): Promise<string>;
}
