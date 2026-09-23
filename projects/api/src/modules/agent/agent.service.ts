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
  acceptsAdvanceReminderOffer,
  advanceReminderLeadQuestion,
  alreadySavedReply,
  ambiguousReminderClock,
  continuesProductContext,
  eventStartQuestion,
  isConversationClose,
  isExplicitClockAnswer,
  isPendingCancellation,
  isRedundantSaveConfirmation,
  isSafetyOrGreeting,
  needsEventStart,
  needsReminderTime,
  normalizeClockShorthand,
  pendingClockCreateEntity,
  pendingCancellationReply,
  quickReplyFor,
  reminderDayPeriodQuestion,
  reminderTimeQuestion,
  requiresProductTool,
  strictScopeReply,
  withoutGenericPostMutationFollowUp,
} from './conversation-intent.js';
import {
  developerInstructions,
  enforcePersonaPronouns,
  turnMessage,
  userProfile,
} from './prompt.js';
import {
  ResponsesClient,
  type ResponseInput,
  type ResponseUsage,
  type ToolDefinition,
} from './responses-client.js';
import { classify, cohort, allowedTools, divergenceOf, isolatedMutationDatePreset, routerReply, situationFor, ROUTER_VERSION, type Intent, type ConversationState } from './semantic-router.js';
import { permitsCall, decodeResult, groundedReply, outcomeLedger, replyIssues, rows, stateFromEvidence, successfulMutations, unverifiedSuccess, type ToolEvidence } from './turn-evidence.js';
import { toolLogLine } from './tool-log.js';
import { currentWeekendRange, nextCalendarWeekday } from './local-time.js';
import { captionlessAttachmentReply } from './attachment-reply.js';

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

const ITEM_LOOKUP_TOOLS = new Set(['search_items', 'get_agenda']);
const MEMORY_LOOKUP_TOOLS = new Set(['search_memory']);

export interface AgentRequest {
  conversationState?: ConversationState;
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
  conversationState?: ConversationState;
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
    const reply = await this.respondRaw(request);

    return {
      ...reply,
      text: enforcePersonaPronouns(
        reply.text,
        request.preference?.persona ?? 'ramah',
        request.user.locale,
      ),
    };
  }

  private async respondRaw(request: AgentRequest): Promise<AgentReply> {
    const now = request.now ?? new Date();
    const locale = supportedLocale(request.user.locale);
    const asked = request.history?.at(-1);
    const freshState = request.conversationState && request.conversationState.version === 1 &&
      now.getTime() - new Date(request.conversationState.at).getTime() < 30 * 60_000
      ? request.conversationState : undefined;
    const pending = freshState?.pendingQuestion ?? pendingQuestion(request.history);
    const routedText = pending
      ? normalizeClockShorthand(request.text)
      : request.text;

    // A save-only reply after a verified create refers to work already done.
    if (freshState?.successfulMutations?.some((name) =>
      ['create_item', 'save_memory', 'create_financial_transaction'].includes(name)) &&
      isRedundantSaveConfirmation(request.text)) {
      return {
        text: alreadySavedReply(request.user.locale),
        model: 'deterministic',
        usage: emptyUsage(),
        toolCalls: 0,
      };
    }

    // Cancelling while satsy is still asking for a required detail abandons
    // that unfinished request. There is no stored item to search or delete.
    if (pending && !freshState?.pendingConfirmation && isPendingCancellation(request.text)) {
      return {
        text: pendingCancellationReply(
          request.user.locale,
          request.preference?.persona ?? 'ramah',
        ),
        model: 'deterministic',
        usage: emptyUsage(),
        toolCalls: 0,
      };
    }

    // Accepting an offer for an advance notification updates the existing
    // reminder. If the offer omitted the lead, ask for that missing value
    // before routing so an acknowledgement cannot become a duplicate create.
    if (pending && acceptsAdvanceReminderOffer(request.text, pending)) {
      return {
        text: advanceReminderLeadQuestion(
          request.user.locale,
          request.preference?.persona ?? 'ramah',
        ),
        model: 'deterministic',
        usage: emptyUsage(),
        toolCalls: 0,
      };
    }

    const routerEnabled = this.config.routerMode && this.config.routerMode !== 'off' && cohort(request.user.id, this.config);
    const enforcing = routerEnabled && this.config.routerMode === 'enforce';
    const classifierUsage = emptyUsage();
    let intent: Intent | undefined;
    let routerFailed = false;
    // A bare acknowledgement after a completed reply closes the conversation
    // in every router mode. Only an actual pending question may turn "oke"
    // into confirmation for more work.
    if (!pending && isConversationClose(request.text)) {
      return {
        text: quickReplyFor(request.user.locale),
        model: 'deterministic',
        usage: emptyUsage(),
        toolCalls: 0,
      };
    }

    // Enforce mode decides from the semantic router alone. The keyword gates
    // below are the legacy path (off, shadow, or users outside the cohort),
    // and in shadow they still run so the intent_route line can compare.
    let contextualFollowUp = false;
    let scopedReply: string | undefined;
    if (!enforcing) {
      const previousAssistantMessage = [...(request.history ?? [])]
        .reverse()
        .find((message) => message.role === 'assistant')?.content;
      contextualFollowUp = !!freshState?.pendingConfirmation ||
        continuesProductContext(request.text, previousAssistantMessage);
      scopedReply = strictScopeReply(
        request.text,
        request.user.locale,
        pending !== undefined,
        contextualFollowUp,
        request.preference?.persona ?? 'ramah',
      );
    }

    if (enforcing || (routerEnabled && !isSafetyOrGreeting(request.text))) {
      const started = Date.now();
      let classified = await classify(this.client, this.config, {
        userId: request.user.id, text: routedText, history: request.history, state: freshState,
        now, timezone: request.user.timezone,
      });
      accumulate(classifierUsage, classified.usage);
      // A transient/invalid classifier response must be decided by the AI
      // classifier again. Never infer an intent from command keywords here.
      if (classified.failed && !(pending && isExplicitClockAnswer(routedText))) {
        classified = await classify(this.client, this.config, {
          userId: request.user.id, text: routedText, history: request.history, state: freshState,
          now, timezone: request.user.timezone,
        });
        accumulate(classifierUsage, classified.usage);
      }
      // Shadow mode exists to produce this line: how the two routers differ on
      // real traffic, per turn, before any percentage of users is moved over.
      this.logger.log(JSON.stringify({ event: 'intent_route', version: ROUTER_VERSION,
        messageId: request.messageId, mode: this.config.routerMode, scope: classified.intent.scope, failed: classified.failed,
        actions: classified.intent.actions.map((action) => `${action.entity}:${action.operation}`),
        confidence: classified.intent.confidence,
        conversation: classified.intent.conversation, effort: classified.intent.effort, needsMemory: classified.intent.needsMemory,
        ...(enforcing ? {} : { legacyRejected: !!scopedReply, divergence: divergenceOf(classified, !!scopedReply) }),
        latencyMs: Date.now() - started,
        inputTokens: classified.usage.inputTokens, outputTokens: classified.usage.outputTokens }));
      if (enforcing) {
        intent = classified.intent;
        routerFailed = classified.failed;
        if (intent.mutationDatePreset !== 'none') {
          const isolatedDate = await isolatedMutationDatePreset(this.client, this.config, routedText);
          accumulate(classifierUsage, isolatedDate.usage);
          intent = { ...intent, mutationDatePreset: isolatedDate.preset };
        }
        const recoveredEntity = pending && isExplicitClockAnswer(routedText)
          ? pendingClockCreateEntity(pending)
          : undefined;
        if (recoveredEntity && intent.scope === 'unclear') {
          intent = {
            scope: 'in_scope', confidence: 1,
            actions: [{ entity: recoveredEntity, operation: 'create', explicitMutation: true }],
            needsClarification: false, conversation: 'none', effort: 'complex', needsMemory: false,
            hasOutOfScopePart: false, allResults: false, readMode: 'none', requestedLimit: null,
            dueAfter: null, dueBefore: null, timePreset: 'none', mutationDatePreset: 'none',
          };
          routerFailed = false;
          this.logger.log(JSON.stringify({ event: 'intent_recovered', messageId: request.messageId,
            reason: 'pending_clock_answer', entity: recoveredEntity }));
        }
      }
    }
    if (intent?.timePreset === 'this_weekend') {
      intent = { ...intent, ...currentWeekendRange(now, request.user.timezone) };
    }
    // Ingestion is the authority for a captionless upload: by the time this
    // labelled block reaches the agent, the file and its extracted metadata
    // are already stored. A deterministic acknowledgement prevents a read-only
    // turn's empty mutation ledger from becoming "no changes were saved".
    const attachmentReply = intent?.actions.length === 1 &&
      intent.actions[0]?.entity === 'file' &&
      intent.actions[0].operation === 'read' &&
      !intent.actions[0].explicitMutation
      ? captionlessAttachmentReply(
          routedText,
          request.user.locale,
          request.preference?.persona ?? 'ramah',
        )
      : undefined;
    if (attachmentReply && intent) {
      return {
        text: attachmentReply,
        model: 'deterministic',
        usage: classifierUsage,
        toolCalls: 0,
        conversationState: stateFromEvidence(intent, [], attachmentReply, now),
      };
    }
    const mutationDate = intent?.mutationDatePreset !== undefined && intent.mutationDatePreset !== 'none'
      ? nextCalendarWeekday(now, request.user.timezone, [
          'next_week_sunday', 'next_week_monday', 'next_week_tuesday', 'next_week_wednesday',
          'next_week_thursday', 'next_week_friday', 'next_week_saturday',
        ].indexOf(intent.mutationDatePreset))
      : undefined;
    if (scopedReply) {
      return {
        text: scopedReply,
        model: 'deterministic',
        usage: classifierUsage,
        toolCalls: 0,
      };
    }

    if (!intent) {
      const answeringTimeQuestion = pending !== undefined && /\b(?:jam|waktu|time)\b/i.test(pending);
      const ambiguousClock = ambiguousReminderClock(routedText, answeringTimeQuestion);
      const text = ambiguousClock
        ? reminderDayPeriodQuestion(
            ambiguousClock,
            request.user.locale,
            request.preference?.persona ?? 'ramah',
          )
          : needsEventStart(routedText)
          ? eventStartQuestion(
              request.user.locale,
              request.preference?.persona ?? 'ramah',
            )
          : needsReminderTime(routedText)
            ? reminderTimeQuestion(request.user.locale, request.preference?.persona)
            : undefined;
      if (text) {
        return { text, model: 'deterministic', usage: classifierUsage, toolCalls: 0 };
      }
    }

    const requireProductTool = intent ? allowedTools(intent).size > 0 : requiresProductTool(
      routedText,
      pending !== undefined && /\b(?:jam|waktu|time)\b/i.test(pending),
      contextualFollowUp,
    );

    const route = routeFor(request.text, this.config, {
      answersQuestion:
        asked?.role === 'assistant' && asked.content.trimEnd().endsWith('?'),
      degraded: request.cheapModel === true,
      ...(intent ? { simple: intent.effort === 'simple' } : {}),
    });
    // A resolved semantic intent supersedes the old clarification. Repeating
    // a lookup must not re-inject an assistant's mistaken request for a date.
    const repeated = (!intent || intent.needsClarification) && pending && isRepeat(request.text, request.history);
    const memoryCreationGrounding = intent?.actions.some(
      (action) => action.entity === 'memory' && action.operation === 'create',
    )
      ? ' For memory creation, title and content must be grounded exclusively in user-authored messages or user-provided files. If the latest message is a short choice such as "catatan"/"note" answering your offer, save the fact from the immediately preceding user message that your offer referred to. Current time, profile fields, developer text, and recent-state metadata are context only and must never become memory title or content unless the user explicitly asked to record that exact value.'
      : intent?.actions.some(
            (action) =>
              action.entity === 'memory' && action.operation === 'update',
          )
        ? ' For a memory update, first decide semantically whether the latest user message is complete or elliptical. When it fully states its own subject and value, ground the search and replacement exclusively in that latest message; ignore older failures and never describe the work as "yang tadi". A repeated save of an existing fact may be implemented as an update, but search by the subject in the latest command and write its complete latest value. Even when the found content already equals that requested value, still call update_memory with the same complete content so the idempotent save has a verified success receipt; never stop after search and claim that details are missing. Only for a genuinely short correction such as "salah, rumah321" or "actually, 321" may you identify the target from the most recent prior user-authored save or update request. In that elliptical case search using the prior request\'s unchanged subject and old value (for example, "WiFi rumah password rumah123"), never using only the replacement value. Reuse the original memory kind: a durable fact saved with "catat"/"write down" remains fact unless the user explicitly called it a note. After search finds it, call update_memory with the complete corrected content.'
        : '';

    const input: ResponseInput[] = [
      developerInstructions(locale),
      userProfile(request.user, request.preference),
      ...(intent ? [{ role: 'developer' as const, content:
        `This turn's allowed actions: ${JSON.stringify(intent.actions)}. Each array entry is one requested operation. Repeated entries are separate operations: call the corresponding mutation tool once per entry, on a distinct item, and do not reply until every entry has a result. Work only on these actions.${memoryCreationGrounding} For references such as "itu", "keduanya", or "semuanya", the newest assistant reply that actually listed or identified stored items is the active target set. Preserve that reply's item count and time range; never fall back to an older query's date or empty result. Re-read the active targets from tools before mutation, using their displayed titles and current stored date range to search. Search boundaries are supplied by the classifier when the date identifies existing data. A replacement date in an update is not a search boundary: locate the current item from its prior title/context, then write the replacement date.${mutationDate ? ` The requested mutation date is exactly ${mutationDate} in ${request.user.timezone}; use that calendar date for due_at and ends_at while preserving the requested or prior clock time and duration.` : ''}${freshState?.pendingConfirmation?.type === 'event_conflict' && intent.actions.some((action) => action.entity === 'event' && action.operation === 'create') ? ' The prior event creation is pending because of a conflict and does not exist yet. If the latest message revises one detail, call create_item with the original title/date/time/duration plus only that revision; a location fragment belongs in the event body/location and is never a new title or update_item call.' : ''} Read response mode: ${intent.readMode}. For detail mode, answer only the requested fact about the item identified by conversation context, using current tool results including body/notes. Do not list unrelated search hits. If the target is ambiguous, ask which one; if the fact is missing, say it is not recorded. ${intent.hasOutOfScopePart ? 'Briefly decline the unrelated part.' : ''} Read before updating/deleting; do not infer an ordinal from database order. Ask the user to identify the title if ambiguous. Do not invent stored data or interpret old confirmations as fresh facts. ${freshState ? 'Recent state (hints, re-read before mutation): ' + JSON.stringify(freshState) : ''}` }] : []),
      ...(request.history ?? []),
      turnMessage({
        now,
        timezone: request.user.timezone,
        locale,
        text: routedText,
        memories: await this.recall(request, intent),
        ...(repeated && pending ? { unansweredQuestion: pending } : {}),
      }),
    ];

    const total: ResponseUsage = { ...classifierUsage };
    const evidence: ToolEvidence[] = [];
    const allowed = intent ? allowedTools(intent) : undefined;

    // No product work: the persona model still writes the words, from a
    // description of the situation. The fixed text is only for when it cannot.
    if (intent && intent.scope !== 'in_scope') {
      const draft = await this.writeReply(input, route, request, situationFor(intent, routerFailed), total);
      const text = draft && !unverifiedSuccess(draft, [])
        ? draft
        : routerReply(intent, locale === 'en-US', routerFailed);
      return { text, model: route.model, usage: total, toolCalls: 0,
        conversationState: stateFromEvidence(intent, [], text, now) };
    }
    // The reply keeps the model's wording and persona. Accuracy is checked
    // against the evidence; a reply that fails the check is rewritten once
    // from the verified outcome, and only then replaced by a plain receipt.
    const finish = async (proposed: string): Promise<Pick<AgentReply, 'text' | 'conversationState'>> => {
      if (!intent) return { text: unverifiedSuccess(proposed, evidence)
        ? locale === 'en-US'
          ? 'Nothing has been saved yet. Please confirm the item and its date and time.'
          : 'Belum ada yang tersimpan. Pastikan dulu item, tanggal, dan jam yang dimaksud, ya.'
        : proposed };
      // Existing-item writes are especially vulnerable to context bleed: the
      // model may accurately name today's change and then append an older
      // task/status from history. Build these confirmations exclusively from
      // this turn's tool results, whose ids and stored values are authoritative.
      const exactItemReceipt = evidence.some((entry) =>
        ['update_item', 'delete_item', 'complete_item', 'snooze_item'].includes(entry.name));
      if (exactItemReceipt) {
        let text = groundedReply(
          intent,
          evidence,
          '',
          locale === 'en-US',
          request.user.timezone,
          request.preference?.persona ?? 'ramah',
        );
        if (successfulMutations(evidence).length > 0) {
          text = withoutGenericPostMutationFollowUp(text);
        }
        return { text, conversationState: stateFromEvidence(intent, evidence, text, now) };
      }
      const stepFailed = evidence.some((e) => e.result.ok !== true);
      const issues = replyIssues(intent, evidence, proposed, request.text, request.user.timezone);
      let text: string | undefined = proposed;
      if (stepFailed || issues.length) {
        const rewrite = await this.writeReply([...input, { role: 'assistant', content: proposed }], route, request,
          `Rewrite your last reply to the user. ${issues.join(' ')} ${stepFailed ? 'Some steps were not done: say plainly which, without technical details.' : ''} Verified outcome of this turn: ${outcomeLedger(evidence)}. Only what is under "changed" happened; name each changed item by its title. Keep your persona and the user's language.`,
          total);
        text = rewrite && replyIssues(intent, evidence, rewrite, request.text, request.user.timezone).length === 0 ? rewrite : undefined;
        this.logger.log(JSON.stringify({ event: 'agent_reply_check', messageId: request.messageId, issues, stepFailed, rewritten: !!text }));
      }
      text ??= groundedReply(
        intent,
        evidence,
        proposed,
        locale === 'en-US',
        request.user.timezone,
        request.preference?.persona ?? 'ramah',
      );
      if (successfulMutations(evidence).length > 0) {
        text = withoutGenericPostMutationFollowUp(text);
      }
      return { text, conversationState: stateFromEvidence(intent, evidence, text, now) };
    };
    let toolCalls = 0;
    const attachmentIds: string[] = [];
    const attachFile = request.fileDelivery
      ? (id: string) => {
          if (!attachmentIds.includes(id)) attachmentIds.push(id);
        }
      : undefined;

    for (let turn = 0; turn < MAX_TOOL_TURNS; turn += 1) {
      const remainingMutations = intent ? remainingItemMutations(intent, evidence) : [];
      const freshItemLookupRequired = !!intent && itemMutationNeedsFreshLookup(intent, evidence);
      const freshMemoryLookupRequired = !!intent && memoryMutationNeedsFreshLookup(intent, evidence);
      const requiredLookupTools = freshItemLookupRequired
        ? ITEM_LOOKUP_TOOLS
        : freshMemoryLookupRequired
          ? MEMORY_LOOKUP_TOOLS
          : undefined;
      const continuingBatch = evidence.some((entry) =>
        ['create_item', 'update_item', 'delete_item', 'complete_item', 'snooze_item'].includes(entry.name) &&
          entry.result.ok === true,
      ) && remainingMutations.length > 0;
      const response = await this.client.create({
        model: route.model,
        input,
        tools: (allowed ? this.definitions.filter((tool) => allowed.has(tool.name)) : this.definitions)
          .filter((tool) => !requiredLookupTools || requiredLookupTools.has(tool.name)),
        ...(intent ? { parallelToolCalls: remainingMutations.length > 1 } : {}),
        maxOutputTokens: this.config.maxOutputTokens,
        ...((turn === 0 && requireProductTool) || continuingBatch || !!requiredLookupTools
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
          ...(await finish(fallbackFor(request.user.locale).refusal)),
          model: route.model,
          usage: total,
          toolCalls,
        };
      }

      if (response.toolCalls.length === 0) {
        if (continuingBatch) {
          input.push({ role: 'developer', content:
              `The user requested more item changes than you have completed. ` +
              `${remainingMutations.length} mutation call(s) are still required for: ` +
              `${remainingMutations.join(', ')}. Apply each remaining operation to its distinct item now; ` +
              `do not mutate an item already listed under changed and do not reply yet.` });
          continue;
        }
        return {
          ...(await finish(response.text?.trim() || fallbackFor(request.user.locale).empty)),
          model: route.model,
          usage: total,
          toolCalls,
          ...(attachmentIds.length ? { attachmentIds } : {}),
        };
      }

      // Parallel calls are on by default from GPT-5 up. Run them together, and
      // return every result before asking again — a missing `call_id` is an
      // error, not a silent gap.
      const execute = async (call: typeof response.toolCalls[number]) => {
        let args = decodeResult(call.arguments);
        let toolArguments = call.arguments;
        if (call.name === 'search_items' && intent?.dueAfter && intent.dueBefore) {
          args = { ...args, due_after: intent.dueAfter, due_before: intent.dueBefore };
          toolArguments = JSON.stringify(args);
        }
        if (mutationDate && ['create_item', 'update_item'].includes(call.name)) {
          const onDate = (value: unknown): unknown => {
            if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) return value;
            const separator = value.indexOf('T');
            return separator > 0 ? `${mutationDate}${value.slice(separator)}` : value;
          };
          args = { ...args, due_at: onDate(args.due_at), ends_at: onDate(args.ends_at) };
          toolArguments = JSON.stringify(args);
        }
        const started = Date.now();
        const blocked = !!intent && !permitsCall(intent, call.name, args, evidence);
        let output = blocked
          ? JSON.stringify({ ok: false, code: 'intent_mismatch', reason: 'Read the intended item first; only perform the requested operation.' })
          : await this.runTool(
              call.name,
              toolArguments,
              request.user,
              now,
              request.messageId,
              attachFile,
              freshState?.pendingConfirmation?.type === 'event_conflict' &&
                call.name === freshState.pendingConfirmation.tool,
            );
        evidence.push({ name: call.name, args, result: decodeResult(output) });
        this.logger.log(toolLogLine({ messageId: request.messageId, userId: request.user.id,
          mode: routerEnabled ? this.config.routerMode : 'off', turn, name: call.name, args,
          result: decodeResult(output), blocked, latencyMs: Date.now() - started,
          payload: this.config.toolLogPayload === true }));
        if (intent && (intent.allResults || (intent.requestedLimit ?? 0) > 20) && ['search_items', 'get_agenda'].includes(call.name)) {
          let page = decodeResult(output);
          const combined = { ...page };
          let pageArgs = args;
          for (let count = 1; count < 50 && page.ok === true; count += 1) {
            const next = page.next_offset;
            const scheduled = page.scheduled_next_offset;
            const task = page.task_next_offset;
            if (next == null && scheduled == null && task == null) break;
            pageArgs = call.name === 'search_items'
              ? { ...args, offset: next }
              : { ...args, scheduled_offset: scheduled ?? page.scheduled_offset, task_offset: task ?? page.task_offset };
            page = decodeResult(await this.runTool(call.name, JSON.stringify(pageArgs), request.user, now, request.messageId));
            toolCalls += 1;
            evidence.push({ name: call.name, args: pageArgs, result: page });
            for (const key of ['items', 'scheduled', 'open_tasks']) {
              if (Array.isArray(page[key])) combined[key] = [...new Map([...(Array.isArray(combined[key]) ? combined[key] as Record<string, unknown>[] : []), ...page[key] as Record<string, unknown>[]].map((row) => [row.id, row])).values()];
            }
            for (const key of ['next_offset', 'scheduled_next_offset', 'task_next_offset']) combined[key] = page[key];
          }
          output = JSON.stringify(combined);
        }
        return {
          type: 'function_call_output' as const,
          call_id: call.call_id,
          output,
        };
      };
      const outputs = [];
      if (intent) {
        for (const call of response.toolCalls) outputs.push(await execute(call));
      } else outputs.push(...await Promise.all(response.toolCalls.map(execute)));

      toolCalls += response.toolCalls.length;

      // A missing schedule is a product fact, not prose for the model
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
        const text = [...new Set(blockingFailures)].join('\n');
        return {
          text,
          ...(intent ? { conversationState: stateFromEvidence(intent, evidence, text, now) } : {}),
          model: route.model,
          usage: total,
          toolCalls,
        };
      }

      input.push(...response.toolCalls, ...outputs);
      if (intent) {
        input.push({ role: 'developer', content: `Verified outcome so far: ${outcomeLedger(evidence)}. This is internal evidence, not a reply template. When you reply, present only what is under "changed" as done and name each changed item by its title. Only if "not_done" contains entries, explain the unsuccessful actions in plain language. If it is absent or empty, say nothing about failures or unfinished work; do not add "none" or "tidak ada" for an empty section. Never print ledger keys ("changed", "not_done", "found"), tool names, or raw error codes as status labels. Write naturally in your persona and the user's language; no receipts or bullet templates for a single item.` });
      }
    }

    // Out of turns. Answering with something is the rule; going quiet is not
    // an option (doc 02 §8).
    this.logger.warn(
      `Hit the ${MAX_TOOL_TURNS}-turn limit for user ${request.user.id}`,
    );

    return {
      ...(await finish(fallbackFor(request.user.locale).partial)),
      model: route.model,
      usage: total,
      toolCalls,
      ...(attachmentIds.length ? { attachmentIds } : {}),
    };
  }

  /** A tool-free reply in persona. Undefined when the model cannot give one, so the caller picks the fallback. */
  private async writeReply(
    input: ResponseInput[],
    route: ReturnType<typeof routeFor>,
    request: AgentRequest,
    note: string,
    usage: ResponseUsage,
  ): Promise<string | undefined> {
    try {
      const response = await this.client.create({
        model: route.model,
        input: [...input, { role: 'developer', content: note }],
        tools: [],
        maxOutputTokens: this.config.maxOutputTokens,
        promptCacheKey: `user:${request.user.id}:${supportedLocale(request.user.locale)}`,
        reasoningEffort: route.reasoningEffort,
        temperature: route.temperature,
      });
      accumulate(usage, response.usage);
      return (!response.refusal && response.text?.trim()) || undefined;
    } catch (error) {
      this.logger.warn(`Reply composition failed for user ${request.user.id}: ${String(error)}`);
      return undefined;
    }
  }

  /**
   * F06 §4: memory is not retrieved on every turn. For "ingetin besok jam 9" a
   * search is pure cost with no benefit, and CRUD is most of the traffic — so
   * this is the difference that decides the margin, not a micro-optimisation.
   *
   * A failure here loses context, not the turn: answering without the memory
   * beats not answering.
   */
  private async recall(request: AgentRequest, intent?: Intent): Promise<string[] | undefined> {
    const wanted = intent ? intent.needsMemory : shouldRetrieveMemory(request.text);
    if (!wanted || !this.memories.isConfigured) {
      return undefined;
    }

    try {
      const hits = await this.memories.retrieve(request.user.id, request.text);

      return hits.length > 0
        ? hits.map((hit) =>
            hit.kind === 'note' && hit.summary
              ? `${hit.summary}\n${hit.content}`
              : (hit.summary ?? hit.content),
          )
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
    allowEventConflict = false,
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
      allowEventConflict,
      ...(attachFile ? { attachFile } : {}),
    });
  }
}

/**
 * Match successful item writes against the router's one-entry-per-operation
 * contract. A batch stays open until every requested item mutation has a write.
 */
function remainingItemMutations(intent: Intent, evidence: ToolEvidence[]): string[] {
  const toolFor = (operation: string): string | undefined => ({
    create: 'create_item',
    update: 'update_item',
    delete: 'delete_item',
    complete: 'complete_item',
    snooze: 'snooze_item',
  })[operation];
  const requested = intent.actions
    .filter((action) => toolFor(action.operation) && action.explicitMutation &&
      ['reminder', 'task', 'event'].includes(action.entity))
    .map((action) => `${toolFor(action.operation)}:${action.entity}`);
  const candidates = evidence
    .filter((entry) => ['search_items', 'get_agenda'].includes(entry.name) && entry.result.ok === true)
    .flatMap((entry) => rows(entry.result));
  const completed = evidence
    .filter((entry) => ['create_item', 'update_item', 'delete_item', 'complete_item', 'snooze_item'].includes(entry.name) &&
      entry.result.ok === true)
    .map((entry) => {
      const target = candidates.find((row) => row.id === entry.args.id);
      return `${entry.name}:${String(entry.result.kind ?? entry.args.kind ?? target?.kind ?? '')}`;
    });

  return requested.filter((operation) => {
    const matched = completed.indexOf(operation);
    if (matched === -1) return true;
    completed.splice(matched, 1);
    return false;
  });
}

/** Existing-item mutations must establish their target from this turn's data. */
function itemMutationNeedsFreshLookup(intent: Intent, evidence: ToolEvidence[]): boolean {
  const changesExistingItem = intent.actions.some((action) =>
    ['reminder', 'task', 'event'].includes(action.entity) &&
    ['update', 'delete', 'complete', 'snooze'].includes(action.operation));
  if (!changesExistingItem) return false;

  return !evidence.some((entry) =>
    ITEM_LOOKUP_TOOLS.has(entry.name) && entry.result.ok === true);
}

/** Memory updates and deletes also need a current id returned by search. */
function memoryMutationNeedsFreshLookup(intent: Intent, evidence: ToolEvidence[]): boolean {
  const changesExistingMemory = intent.actions.some((action) =>
    action.entity === 'memory' && ['update', 'delete'].includes(action.operation));
  if (!changesExistingMemory) return false;

  return !evidence.some((entry) =>
    MEMORY_LOOKUP_TOOLS.has(entry.name) && entry.result.ok === true);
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
      ['reminder_time_required', 'event_conflict_confirmation_required'].includes(String(result.code)) &&
      typeof result.reason === 'string' &&
      result.reason.trim().length > 0
      ? result.reason.trim()
      : undefined;
  } catch {
    return undefined;
  }
}
