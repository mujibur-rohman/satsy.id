import type { User } from '../../../database/entities/index.js';
import type { ToolDefinition } from '../responses-client.js';

export interface ToolContext {
  user: User;
  now: Date;
}

export interface AgentTool {
  readonly definition: ToolDefinition;
  /**
   * Returns what the model should see. A failure is described here rather
   * than thrown: §5 requires a `function_call_output` either way, and leaving
   * one out confuses the model into a strange reply.
   */
  run(args: Record<string, unknown>, context: ToolContext): Promise<string>;
}
