import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
import type { AgentConfig } from '../../config/configuration.js';
import { API_ERRORS } from '../../common/copy/api-errors.copy.js';
import {
  ResponsesClient,
  type FunctionCallInput,
  type ResponseRequest,
  type ResponseResult,
} from './responses-client.js';

/** Everything the agent sends is a chat reply; long-form streaming is F06/F08 territory. */
@Injectable()
export class OpenAiResponsesClient extends ResponsesClient {
  private readonly logger = new Logger(OpenAiResponsesClient.name);
  private readonly client: OpenAI | null;
  private readonly kieClient: OpenAI | null;
  private readonly provider: 'openai' | 'kie';
  private readonly fallbackToOpenai: boolean;

  constructor(config: ConfigService) {
    super();

    const {
      apiKey,
      kieApiKey,
      provider = 'openai',
      kieFallbackOpenai = true,
    } = config.getOrThrow<AgentConfig>('agent');
    this.provider = provider;
    this.fallbackToOpenai = kieFallbackOpenai;
    this.client = apiKey ? new OpenAI({ apiKey }) : null;
    this.kieClient = kieApiKey ? new OpenAI({
      apiKey: kieApiKey,
      baseURL: 'https://api.kie.ai/codex/v1',
      // Fail fast so the OpenAI fallback kicks in instead of a 10-minute hang.
      timeout: 60_000,
      maxRetries: kieFallbackOpenai && apiKey ? 0 : 2,
    }) : null;

    if (!this.client) {
      this.logger.warn(
        'OPENAI_API_KEY is not set — OpenAI models, embeddings, and media processing are unavailable',
      );
    }
  }

  get isConfigured(): boolean {
    if (this.provider === 'kie') {
      return this.kieClient !== null || (this.fallbackToOpenai && this.client !== null);
    }
    return this.client !== null;
  }

  async create(request: ResponseRequest): Promise<ResponseResult> {
    if (this.provider === 'kie' && KIE_MODELS[request.model]) {
      try {
        return await this.createKie(request);
      } catch (error) {
        // The caller gave up; retrying elsewhere would answer nobody.
        if (!this.fallbackToOpenai || !this.client || request.signal?.aborted) {
          throw error;
        }
        this.logger.warn(
          `Kie failed for ${request.model}, retrying on OpenAI: ${(error as Error).message}`,
        );
        return this.createOpenAi(request);
      }
    }
    return this.createOpenAi(request);
  }

  private async createOpenAi(request: ResponseRequest): Promise<ResponseResult> {
    if (!this.client) {
      throw new ServiceUnavailableException(API_ERRORS.agentNotConfigured);
    }

    const response = await this.client.responses.create({
      model: request.model,
      max_output_tokens: request.maxOutputTokens,
      input: request.input.map(toApiInput) as never,
      tools: request.tools as never,
      parallel_tool_calls: request.parallelToolCalls ?? true,
      ...(request.toolChoice && { tool_choice: request.toolChoice }),
      prompt_cache_key: request.promptCacheKey,
      ...(request.reasoningEffort && {
        reasoning: { effort: request.reasoningEffort },
      }),
      ...(request.temperature !== undefined && {
        temperature: request.temperature,
      }),
    } as never, {
      ...(request.signal ? { signal: request.signal } : {}),
      ...(request.timeoutMs ? { timeout: request.timeoutMs, maxRetries: 0 } : {}),
    });

    return this.toResult(response as never);
  }

  private async createKie(request: ResponseRequest): Promise<ResponseResult> {
    if (!this.kieClient) {
      throw new ServiceUnavailableException(API_ERRORS.agentNotConfigured);
    }
    if (request.reasoningEffort && !['low', 'medium', 'high', 'xhigh'].includes(request.reasoningEffort)) {
      throw new ServiceUnavailableException('Unsupported Kie reasoning effort');
    }
    // Kie's documented subset omits cache keys, token limits, strict schemas,
    // temperature and parallel_tool_calls. `tool_choice: "required"` is not
    // documented either, but a live request honours it — with `auto` Luna
    // answers a greeting in prose and the turn dies below. The local check
    // stays as a guard in case Kie ever stops passing it through.
    const response = await this.kieClient.responses.create({
      model: KIE_MODELS[request.model],
      stream: false,
      input: request.input.map(toApiInput),
      ...(request.tools.length ? {
        tools: request.tools.map(({ strict: _strict, ...tool }) => tool),
        tool_choice: request.toolChoice ?? 'auto',
      } : {}),
      ...(request.reasoningEffort ? { reasoning: { effort: request.reasoningEffort } } : {}),
    } as never, {
      ...(request.signal ? { signal: request.signal } : {}),
      ...(request.timeoutMs ? { timeout: request.timeoutMs, maxRetries: 0 } : {}),
    });
    const result = this.toResult(response as never);
    if (!result.refusal && request.toolChoice === 'required' && result.toolCalls.length === 0) {
      throw new ServiceUnavailableException('Kie did not return the required tool call');
    }
    if (request.parallelToolCalls === false && result.toolCalls.length > 1) {
      throw new ServiceUnavailableException('Kie returned multiple tool calls when only one was allowed');
    }
    return result;
  }

  private toResult(response: {
    output?: unknown[];
    usage?: {
      input_tokens?: number;
      output_tokens?: number;
      input_tokens_details?: { cached_tokens?: number };
      output_tokens_details?: { reasoning_tokens?: number };
    };
  }): ResponseResult {
    const output = response.output ?? [];
    const toolCalls: FunctionCallInput[] = [];
    // Newer models can emit several message items (commentary, then the final
    // answer, sometimes a repeat). Only one answer is sent: the item marked
    // final_answer, or else the last message that has text.
    const messages: { phase?: string; text: string }[] = [];
    let refusal: string | null = null;

    // Every item's type is checked. Reading the first item's text blindly is
    // how a refusal turns into satsy saying nothing at all (§2).
    for (const raw of output) {
      const item = raw as {
        type?: string;
        call_id?: string;
        name?: string;
        arguments?: string;
        refusal?: string;
        content?: { type?: string; text?: string; refusal?: string }[];
        phase?: string;
      };

      if (item.type === 'function_call' && item.call_id && item.name) {
        toolCalls.push({
          type: 'function_call',
          call_id: item.call_id,
          name: item.name,
          arguments: item.arguments ?? '{}',
        });

        continue;
      }

      const parts: string[] = [];
      for (const part of item.content ?? []) {
        if (part.type === 'refusal' && part.refusal) {
          refusal = part.refusal;
        } else if (part.text) {
          parts.push(part.text);
        }
      }
      if (parts.length) messages.push({ phase: item.phase, text: parts.join('\n') });

      if (item.type === 'refusal' && item.refusal) {
        refusal = item.refusal;
      }
    }

    return {
      text: (messages.find((m) => m.phase === 'final_answer') ?? messages.at(-1))?.text.trim() || null,
      refusal,
      toolCalls,
      usage: {
        inputTokens: response.usage?.input_tokens ?? 0,
        outputTokens: response.usage?.output_tokens ?? 0,
        cachedTokens: response.usage?.input_tokens_details?.cached_tokens ?? 0,
        reasoningTokens:
          response.usage?.output_tokens_details?.reasoning_tokens ?? 0,
      },
    };
  }
}

const KIE_MODELS: Record<string, string> = {
  'gpt-5.6-luna': 'gpt-5-6-luna',
  'gpt-5.6-sol': 'gpt-5-6-sol',
};

/**
 * Strips the port's own bookkeeping on the way out. Everything else goes over
 * the wire as it is.
 *
 * `cacheBreakpoint` marks where the per-session prefix ends (§3), and the API
 * does have a field for that idea — `prompt_cache_breakpoint: { mode:
 * "explicit" }`. Two things about it are easy to get wrong, and this code has
 * had both:
 *
 * 1. It belongs on a **content block** (`{ type: "input_text", ... }`), not on
 *    the message item. On the item it is rejected outright:
 *    `Unknown parameter: 'input[1].prompt_cache_breakpoint'`.
 * 2. It is only supported from `gpt-5.6` on, and most turns route to the cheap
 *    model (04-desain-ai-agent.md §1), which refuses it the same way.
 *
 * So the flag stays internal and caching runs on the implicit breakpoints every
 * model gets — the prefix is stable and ordered for exactly that reason, and
 * `prompt_cache_key` still routes a user's requests to the same cache. Turning
 * the explicit one on is a small change the day the routing pins 5.6: wrap the
 * content and add the field there, on that model only.
 *
 * Exported for its test, because the failure mode is a 400 from a live request
 * and every test in this codebase uses a fake client.
 */
export function toApiInput(input: unknown): unknown {
  if (
    typeof input !== 'object' ||
    input === null ||
    !('cacheBreakpoint' in input)
  ) {
    return input;
  }

  const { cacheBreakpoint: _internal, ...rest } = input as {
    cacheBreakpoint?: boolean;
  };

  return rest;
}
