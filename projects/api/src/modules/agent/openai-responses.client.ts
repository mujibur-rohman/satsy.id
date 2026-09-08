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

  constructor(config: ConfigService) {
    super();

    const { apiKey } = config.getOrThrow<AgentConfig>('agent');
    this.client = apiKey ? new OpenAI({ apiKey }) : null;

    if (!this.client) {
      this.logger.warn(
        'OPENAI_API_KEY is not set — satsy cannot understand messages yet',
      );
    }
  }

  get isConfigured(): boolean {
    return this.client !== null;
  }

  async create(request: ResponseRequest): Promise<ResponseResult> {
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
    const textParts: string[] = [];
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

      for (const part of item.content ?? []) {
        if (part.type === 'refusal' && part.refusal) {
          refusal = part.refusal;
        } else if (part.text) {
          textParts.push(part.text);
        }
      }

      if (item.type === 'refusal' && item.refusal) {
        refusal = item.refusal;
      }
    }

    return {
      text: textParts.length > 0 ? textParts.join('\n').trim() : null,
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
