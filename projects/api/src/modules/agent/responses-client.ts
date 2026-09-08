/**
 * The slice of the OpenAI Responses API that satsy uses, behind a port.
 *
 * Not for swapping providers — 04-desain-ai-agent.md §8 shows how far the two
 * shapes differ. It exists so the agent loop can be driven by a scripted
 * client in tests: the loop is where turn limits, refusals and tool failures
 * are handled, and none of that should need a live model to prove.
 */
import type { ReasoningEffort } from '../../config/configuration.js';

export type { ReasoningEffort };

export interface ToolDefinition {
  type: 'function';
  name: string;
  description: string;
  /** Required by structured outputs, together with a complete `required` list. */
  strict: true;
  parameters: Record<string, unknown>;
}

export interface DeveloperInput {
  role: 'developer';
  content: string;
  /**
   * Marks the end of the per-session prefix (§3).
   *
   * Not transmitted: it is what keeps the prompt ordered around a boundary,
   * and `openai-responses.client.ts` explains why the API's own field for it
   * stays off for now.
   */
  cacheBreakpoint?: boolean;
}

export interface MessageInput {
  role: 'user' | 'assistant';
  content: string;
}

export interface FunctionCallOutputInput {
  type: 'function_call_output';
  call_id: string;
  output: string;
}

export interface FunctionCallInput {
  type: 'function_call';
  call_id: string;
  name: string;
  /** JSON-encoded, never an object (§5). */
  arguments: string;
}

export type ResponseInput =
  DeveloperInput | MessageInput | FunctionCallInput | FunctionCallOutputInput;

export interface ResponseRequest {
  signal?: AbortSignal;
  timeoutMs?: number;
  parallelToolCalls?: boolean;
  model: string;
  input: ResponseInput[];
  tools: ToolDefinition[];
  maxOutputTokens: number;
  /** Force an actionable first turn to call a tool instead of claiming success in prose. */
  toolChoice?: 'required';
  /** Routes a user's requests to the same cache node. */
  promptCacheKey: string;
  /**
   * Omitted for models that do not reason, such as `gpt-4o-mini`.
   *
   * Not every reasoning model accepts every level — `minimal` is a
   * `gpt-5.6-sol` value that `gpt-5.6-luna` rejects with a 400 — so the level
   * is configured alongside the model id rather than chosen here.
   */
  reasoningEffort?: ReasoningEffort;
  /**
   * Only ever set for models that do *not* reason: reasoning models reject the
   * parameter outright. Where it is accepted, leaving it unset means 1.0, and
   * the same message comes back worded differently every time.
   */
  temperature?: number;
}

export interface ResponseUsage {
  inputTokens: number;
  outputTokens: number;
  /** Zero on a repeated request means prompt caching broke — nothing else says so. */
  cachedTokens: number;
  reasoningTokens: number;
}

export interface ResponseResult {
  text: string | null;
  /** A refusal is an output item, not a stop reason (§2). */
  refusal: string | null;
  toolCalls: FunctionCallInput[];
  usage: ResponseUsage;
}

export abstract class ResponsesClient {
  abstract create(request: ResponseRequest): Promise<ResponseResult>;
  abstract get isConfigured(): boolean;
}
