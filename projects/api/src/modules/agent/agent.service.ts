import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AgentConfig } from '../../config/configuration.js';
import { supportedLocale } from '../../common/types/locale.type.js';
import type { User, UserPreference } from '../../database/entities/index.js';
import { MemoriesService } from '../memories/memories.service.js';
import { shouldRetrieveMemory } from '../memories/retrieval-trigger.js';
import { AGENT_TOOLS, type AgentTool } from './tools/agent-tool.js';
import { routeFor } from './model-router.js';
import {
  ambiguousReminderClock,
  continuesProductContext,
  eventStartQuestion,
  isConversationClose,
  needsEventStart,
  needsReminderTime,
  quickReplyFor,
  reminderDayPeriodQuestion,
  reminderTimeQuestion,
  requiresProductTool,
  strictScopeReply,
} from './conversation-intent.js';
import { developerInstructions, turnMessage, userProfile } from './prompt.js';
import {
  ResponsesClient,
  type ResponseInput,
  type ResponseUsage,
  type ToolDefinition,
} from './responses-client.js';

/**
 * 04-desain-ai-agent.md §5: a runaway loop is the fastest way to spend one
 * user's entire AI budget on a single message.
 */
export const MAX_TOOL_TURNS = 6;

const FALLBACK_REPLIES = {
  'id-ID': {
    refusal: 'Maaf, yang itu nggak bisa aku bantu.',
    empty: 'Aku belum nangkep maksudnya. Boleh diulang dengan kalimat lain?',
    partial:
      'Udah aku kerjain sebagian, tapi ada yang belum kelar. Coba sebutin sisanya ya.',
  },
  'en-US': {
    refusal: "Sorry, I can't help with that.",
    empty: "I didn't catch that. Could you say it another way?",
    partial:
      'I completed part of that, but something is still unfinished. Tell me what to continue with.',
  },
} as const;

export interface AgentRequest {
  user: User;
  preference: UserPreference | null;
  text: string;
  /** Prior turns, oldest first. Sits between the cached prefix and the volatile tail. */
  history?: { role: 'user' | 'assistant'; content: string }[];
  now?: Date;
  cheapModel?: boolean;
  /** The message being answered. Tools use it to record where an item came from. */
  messageId?: string;
  fileDelivery?: boolean;
}

export interface AgentReply {
  text: string;
  model: string;
  usage: ResponseUsage;
  toolCalls: number;
  attachmentIds?: string[];
}

/**
 * The agent loop, written by hand. The Responses API has no `toolRunner`
 * helper, and for a handful of tools a loop we can read is easier to debug
 * than an orchestration framework (§5).
 */
@Injectable()
export class AgentService {
  private readonly logger = new Logger(AgentService.name);
  private readonly config: AgentConfig;
  private readonly definitions: ToolDefinition[];

  constructor(
    private readonly client: ResponsesClient,
    @Inject(AGENT_TOOLS) private readonly tools: AgentTool[],
    private readonly memories: MemoriesService,
    config: ConfigService,
  ) {
    this.config = config.getOrThrow<AgentConfig>('agent');
    this.definitions = this.tools.map((tool) => tool.definition);
  }

  get isConfigured(): boolean {
    return this.client.isConfigured;
  }

  async respond(request: AgentRequest): Promise<AgentReply> {
    const now = request.now ?? new Date();
    const locale = supportedLocale(request.user.locale);
    const asked = request.history?.at(-1);
    const pending = pendingQuestion(request.history);
    const previousAssistantMessage = [...(request.history ?? [])]
      .reverse()
      .find((message) => message.role === 'assistant')?.content;
    const contextualFollowUp = continuesProductContext(
      request.text,
      previousAssistantMessage,
    );

    if (isConversationClose(request.text)) {
      return {
        text: quickReplyFor(request.user.locale),
        model: 'deterministic',
        usage: emptyUsage(),
        toolCalls: 0,
      };
    }

    const scopedReply = strictScopeReply(
      request.text,
      request.user.locale,
      pending !== undefined,
      contextualFollowUp,
    );
    if (scopedReply) {
      return {
        text: scopedReply,
        model: 'deterministic',
        usage: emptyUsage(),
        toolCalls: 0,
      };
    }

    const ambiguousClock = ambiguousReminderClock(
      request.text,
      pending !== undefined && /\b(?:jam|waktu|time)\b/i.test(pending),
    );
    if (ambiguousClock) {
      return {
        text: reminderDayPeriodQuestion(ambiguousClock, request.user.locale),
        model: 'deterministic',
        usage: emptyUsage(),
        toolCalls: 0,
      };
    }

    if (needsEventStart(request.text)) {
      return {
        text: eventStartQuestion(request.user.locale),
        model: 'deterministic',
        usage: emptyUsage(),
        toolCalls: 0,
      };
    }

    if (needsReminderTime(request.text)) {
      return {
        text: reminderTimeQuestion(
          request.user.locale,
          request.preference?.persona,
        ),
        model: 'deterministic',
        usage: emptyUsage(),
        toolCalls: 0,
      };
    }

    const answeringTimeQuestion =
      pending !== undefined && /\b(?:jam|waktu|time)\b/i.test(pending);
    const requireProductTool = requiresProductTool(
      request.text,
      answeringTimeQuestion,
      contextualFollowUp,
    );

    const route = routeFor(request.text, this.config, {
      answersQuestion:
        asked?.role === 'assistant' && asked.content.trimEnd().endsWith('?'),
      degraded: request.cheapModel === true,
    });
    const repeated = pending && isRepeat(request.text, request.history);

    const input: ResponseInput[] = [
      developerInstructions(locale),
      userProfile(request.user, request.preference),
      ...(request.history ?? []),
      turnMessage({
        now,
        timezone: request.user.timezone,
        locale,
        text: request.text,
        memories: await this.recall(request),
        ...(repeated && pending ? { unansweredQuestion: pending } : {}),
      }),
    ];

    const total: ResponseUsage = {
      inputTokens: 0,
      outputTokens: 0,
      cachedTokens: 0,
      reasoningTokens: 0,
    };
    let toolCalls = 0;
    const attachmentIds: string[] = [];
    const attachFile = request.fileDelivery
      ? (id: string) => {
          if (!attachmentIds.includes(id)) attachmentIds.push(id);
        }
      : undefined;

    for (let turn = 0; turn < MAX_TOOL_TURNS; turn += 1) {
      const response = await this.client.create({
        model: route.model,
        input,
        tools: this.definitions,
        maxOutputTokens: this.config.maxOutputTokens,
        ...(turn === 0 && requireProductTool
          ? { toolChoice: 'required' as const }
          : {}),
        promptCacheKey: `user:${request.user.id}:${locale}`,
        reasoningEffort: route.reasoningEffort,
        temperature: route.temperature,
      });

      accumulate(total, response.usage);

      if (response.refusal) {
        this.logger.warn(`Model refused for user ${request.user.id}`);

        return {
          text: fallbackFor(request.user.locale).refusal,
          model: route.model,
          usage: total,
          toolCalls,
        };
      }

      if (response.toolCalls.length === 0) {
        return {
          text: response.text?.trim() || fallbackFor(request.user.locale).empty,
          model: route.model,
          usage: total,
          toolCalls,
          ...(attachmentIds.length ? { attachmentIds } : {}),
        };
      }

      // Parallel calls are on by default from GPT-5 up. Run them together, and
      // return every result before asking again — a missing `call_id` is an
      // error, not a silent gap.
      const outputs = await Promise.all(
        response.toolCalls.map(async (call) => ({
          type: 'function_call_output' as const,
          call_id: call.call_id,
          output: await this.runTool(
            call.name,
            call.arguments,
            request.user,
            now,
            request.messageId,
            attachFile,
          ),
        })),
      );

      toolCalls += response.toolCalls.length;

      // Quota and missing schedule are product facts, not prose for the model
      // to reinterpret. Their stable codes mark the reason as safe to return
      // directly; internal failures still go back through the model so tool
      // names and implementation details cannot leak.
      const blockingFailures = outputs
        .map((output) => blockingFailureReason(output.output))
        .filter((reason): reason is string => reason !== undefined);
      if (
        blockingFailures.length > 0 &&
        blockingFailures.length === response.toolCalls.length
      ) {
        return {
          text: [...new Set(blockingFailures)].join('\n'),
          model: route.model,
          usage: total,
          toolCalls,
        };
      }

      input.push(...response.toolCalls, ...outputs);
    }

    // Out of turns. Answering with something is the rule; going quiet is not
    // an option (doc 02 §8).
    this.logger.warn(
      `Hit the ${MAX_TOOL_TURNS}-turn limit for user ${request.user.id}`,
    );

    return {
      text: fallbackFor(request.user.locale).partial,
      model: route.model,
      usage: total,
      toolCalls,
      ...(attachmentIds.length ? { attachmentIds } : {}),
    };
  }

  /**
   * F06 §4: memory is not retrieved on every turn. For "ingetin besok jam 9" a
   * search is pure cost with no benefit, and CRUD is most of the traffic — so
   * this is the difference that decides the margin, not a micro-optimisation.
   *
   * A failure here loses context, not the turn: answering without the memory
   * beats not answering.
   */
  private async recall(request: AgentRequest): Promise<string[] | undefined> {
    if (!shouldRetrieveMemory(request.text) || !this.memories.isConfigured) {
      return undefined;
    }

    try {
      const hits = await this.memories.retrieve(request.user.id, request.text);

      return hits.length > 0
        ? hits.map((hit) => hit.summary ?? hit.content)
        : undefined;
    } catch (error) {
      this.logger.warn(
        `Memory retrieval failed for user ${request.user.id}: ${String(error)}`,
      );

      return undefined;
    }
  }

  private async runTool(
    name: string,
    rawArguments: string,
    user: User,
    now: Date,
    messageId?: string,
    attachFile?: (id: string) => void,
  ): Promise<string> {
    const tool = this.tools.find(
      (candidate) => candidate.definition.name === name,
    );

    if (!tool) {
      return JSON.stringify({
        ok: false,
        reason: `Tool ${name} tidak tersedia.`,
      });
    }

    let args: Record<string, unknown>;

    try {
      // `arguments` is a JSON-encoded string, never an object (§5).
      args = JSON.parse(rawArguments) as Record<string, unknown>;
    } catch {
      return JSON.stringify({
        ok: false,
        reason: 'Argumen tool tidak bisa dibaca.',
      });
    }

    return tool.run(args, {
      user,
      now,
      messageId,
      ...(attachFile ? { attachFile } : {}),
    });
  }
}

/**
 * satsy's own last question, when it is still open.
 *
 * A reply ending in "?" is the only signal available here — the loop keeps no
 * state between turns, and adding a `pending_question` column for this would
 * be a migration to store something the transcript already says.
 */
function pendingQuestion(
  history: { role: 'user' | 'assistant'; content: string }[] | undefined,
): string | undefined {
  const asked = history?.at(-1);

  return asked?.role === 'assistant' && asked.content.trimEnd().endsWith('?')
    ? asked.content.trim()
    : undefined;
}

/**
 * Whether the user answered the question by sending the same message again.
 *
 * People do this constantly — the message did not seem to land, so they resend
 * it. Left alone the model reads its own unanswered question as an opening to
 * write a new one, and the user watches satsy ask the same thing three
 * different ways. Saying so explicitly in the turn is what stops it; the
 * developer instructions carry the rule for what to do about it.
 */
function isRepeat(
  text: string,
  history: { role: 'user' | 'assistant'; content: string }[] | undefined,
): boolean {
  const previous = history?.at(-2);

  if (previous?.role !== 'user') return false;

  const normalize = (value: string): string =>
    value
      .toLowerCase()
      .replace(/[^\p{Letter}\p{Number}]+/gu, ' ')
      .trim();
  const said = normalize(text);

  return said.length > 0 && said === normalize(previous.content);
}

function fallbackFor(locale: string) {
  return FALLBACK_REPLIES[supportedLocale(locale)];
}

function accumulate(total: ResponseUsage, usage: ResponseUsage): void {
  total.inputTokens += usage.inputTokens;
  total.outputTokens += usage.outputTokens;
  total.cachedTokens += usage.cachedTokens;
  total.reasoningTokens += usage.reasoningTokens;
}

function emptyUsage(): ResponseUsage {
  return {
    inputTokens: 0,
    outputTokens: 0,
    cachedTokens: 0,
    reasoningTokens: 0,
  };
}

function blockingFailureReason(output: string): string | undefined {
  try {
    const result = JSON.parse(output) as {
      ok?: unknown;
      code?: unknown;
      reason?: unknown;
    };

    return result.ok === false &&
      (result.code === 'quota_exceeded' ||
        result.code === 'reminder_time_required') &&
      typeof result.reason === 'string' &&
      result.reason.trim().length > 0
      ? result.reason.trim()
      : undefined;
  } catch {
    return undefined;
  }
}
