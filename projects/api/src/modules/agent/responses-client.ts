/**
 * The slice of the OpenAI Responses API that satsy uses, behind a port.
 *
 * Not for swapping providers — 04-desain-ai-agent.md §8 shows how far the two
 * shapes differ. It exists so the agent loop can be driven by a scripted
 * client in tests: the loop is where turn limits, refusals and tool failures
 * are handled, and none of that should need a live model to prove.
 */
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
  model: string;
  input: ResponseInput[];
  tools: ToolDefinition[];
  maxOutputTokens: number;
  /** Routes a user's requests to the same cache node. */
  promptCacheKey: string;
  /** Omitted for models that do not reason, such as `gpt-4o-mini`. */
  reasoningEffort?: 'minimal' | 'low' | 'medium' | 'high';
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
