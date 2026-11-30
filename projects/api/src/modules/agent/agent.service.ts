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
  isSilentAcknowledgement,
  languageChange,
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
import { asksForAll, tidyReplyFormat } from './reply-format.js';
import { clockHintText, resolveBareClocks } from './clock-hint.js';
import {
  ResponsesClient,
  type ResponseInput,
  type ResponseUsage,
  type ToolDefinition,
} from './responses-client.js';
import { classify, cohort, allowedTools, divergenceOf, financeRecentCorrection, isExternalMarketPriceQuestion, isInvestmentAdviceQuestion, isolatedMutationDatePreset, isMutation, routerReply, situationFor, ROUTER_VERSION, type Intent, type ConversationState, type PendingReceipt } from './semantic-router.js';
import { maskLongNumbers, permitsCall, decodeResult, financialBudgetReceipt, financialCreateReceipt, financialUpdateReceipt, itemCreateReceipt, memoryMutationReceipt, groundedReply, outcomeLedger, replyIssues, rows, stateFromEvidence, successfulMutations, unverifiedSuccess, type ToolEvidence } from './turn-evidence.js';
import { toolLogLine } from './tool-log.js';
import { currentWeekendRange, nextCalendarWeekday, offsetMinutes, toOffsetIso } from './local-time.js';
import { alignToWeekday } from './weekday-date.js';
import { addDay, dayStart } from '../finance/finance-period.js';
import { attachmentWithCaption, rupiah, storedAttachmentReply, voiceNoteTranscript } from './attachment-reply.js';
import { z } from 'zod';
import { classifyReceipt, type ReceiptDetails } from './receipt-decision.js';
import { responseCard, responseField, responseHeading } from './response-heading.js';
import { clearSchedule, confirmsSchedule } from './clear-schedule.js';
import { matchesRequestedFile, requestedFileName } from './file-request.js';
import { requestedFileRename } from './file-rename.js';
import { requestedFileMove } from './file-move.js';
import { requestedFileDelete, type FileDeleteRequest } from './file-delete.js';
import { followUpImageCaption } from './file-caption.js';
import { onlyLink } from '../ingest/links.js';
import { withoutIngestedBlocks } from '../ingest/media.js';
import { collapseFinanceAmountCorrections, correctedFinanceAmount } from './financial-amount-correction.js';
import { largestExpenseDays, largestExpensePeriod, resolveYearlessFinanceDate, transactionDayListing } from './finance-read-intent.js';
import { containsInternalLeak, privilegedRequestReply, readOnlyUntrustedRequest, READ_ONLY_AGENT_TOOLS } from './prompt-security.js';

/**
 * 04-desain-ai-agent.md §5: a runaway loop is the fastest way to spend one
 * user's entire AI budget on a single message.
 */
export const MAX_TOOL_TURNS = 6;

/** How long turn state, including a receipt not recorded yet, stays usable. */
const STATE_TTL_MS = 30 * 60_000;

/** File types that may show a payment. Vision can mislabel one, so this is not limited to `receipt`. */
const PAYMENT_PROOF_TYPES = new Set(['receipt', 'invoice', 'screenshot', 'photo', 'document', 'other']);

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
  /** All tools operate on the group workspace user, never the owning account. */
  group?: { id: string; channel: string; speaker?: string };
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
/** A confirmation of a just-saved note never echoes long account/ID numbers in full. */
function maskSavedNumbers(reply: AgentReply, text: string): string {
  const saved = reply.conversationState?.successfulMutations?.some((name) =>
    name === 'save_memory' || name === 'update_memory');
  return saved ? maskLongNumbers(text) : text;
}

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
        maskSavedNumbers(reply, tidyReplyFormat(reply.text, {
          locale: request.user.locale,
          showAll: asksForAll(request.text),
        })),
        request.preference?.persona ?? 'ramah',
        request.user.locale,
      ),
    };
  }

  private async respondRaw(request: AgentRequest): Promise<AgentReply> {
    const spoken = voiceNoteTranscript(request.text);
    if (spoken) request = { ...request, text: spoken };
    const now = request.now ?? new Date();
    const locale = supportedLocale(request.user.locale);
    const privilegedReply = privilegedRequestReply(request.text, locale);
    if (privilegedReply) {
      return { text: privilegedReply, model: 'deterministic', usage: emptyUsage(), toolCalls: 0 };
    }
    if (isExternalMarketPriceQuestion(request.text)) {
      return { text: locale === 'en-US'
        ? 'Current market prices are outside what I handle. I can help track your transactions and budgets.'
        : 'Harga pasar saat ini di luar cakupanku. Aku bisa bantu mencatat transaksi dan mengelola budgetmu.',
      model: 'deterministic', usage: emptyUsage(), toolCalls: 0 };
    }
    if (isInvestmentAdviceQuestion(request.text)) {
      return { text: locale === 'en-US'
        ? 'Investment buy or sell advice is outside what I handle. I can help track your transactions and budgets.'
        : 'Saran membeli atau menjual investasi di luar cakupanku. Aku bisa bantu mencatat transaksi dan mengelola budgetmu.',
      model: 'deterministic', usage: emptyUsage(), toolCalls: 0 };
    }
    // Receipts are decided by the model before any keyword gate sees the turn.
    const receipt = await this.handleReceipt(request, freshConversationState(request, now), now, locale);
    if (receipt.reply) return receipt.reply;
    return withPendingReceipt(await this.respondToTurn(request, now, locale), receipt.pending, receipt.usage, now);
  }

  private async respondToTurn(
    request: AgentRequest, now: Date, locale: 'id-ID' | 'en-US',
  ): Promise<AgentReply> {
    const asked = request.history?.at(-1);
    const freshState = freshConversationState(request, now);
    const pending = freshState?.pendingQuestion ?? pendingQuestion(request.history);
    const collapsedText = resolveYearlessFinanceDate(
      collapseFinanceAmountCorrections(request.text), now, request.user.timezone,
    );
    const pendingAmountCorrection = pending && freshState?.actions.some((action) =>
      action.entity === 'finance' && action.operation === 'create')
      ? correctedFinanceAmount(collapsedText) : undefined;
    const routedText = pendingAmountCorrection !== undefined
      ? String(pendingAmountCorrection)
      : pending ? normalizeClockShorthand(collapsedText) : collapsedText;
    const untrustedReadOnly = readOnlyUntrustedRequest(routedText);
    // Bare clocks ("jam 9") are resolved here, once, so neither model asks
    // morning-or-evening. Attachment text is data and is not interpreted.
    const clockHint = clockHintText(
      resolveBareClocks(
        withoutIngestedBlocks(routedText), now, request.user.timezone,
        pending ? [...(request.history ?? [])].reverse().find((m) => m.role === 'user')?.content ?? '' : '',
      ),
      locale === 'en-US',
    );

    const authoredText = withoutIngestedBlocks(request.text).trim();
    const [firstLine, ...otherLines] = authoredText.split(/\n/u);
    const describedLink = onlyLink(firstLine);
    const inlineDescription = otherLines.join(' ').trim();
    if (describedLink && isLinkDescription(inlineDescription)) {
      const saved = await this.saveDescribedLink(request, describedLink, inlineDescription, now);
      if (saved) return saved;
    }

    const pastedLink = onlyLink(request.text);
    if (pastedLink) {
      const reply = locale === 'en-US'
        ? 'What is this link about? Give me a short description and I’ll save it.'
        : 'Link ini tentang apa? Kasih penjelasan singkat, nanti aku simpan.';
      return {
        text: reply, model: 'deterministic', usage: emptyUsage(), toolCalls: 0,
        conversationState: {
          version: 1, at: now.toISOString(), actions: [], pendingQuestion: reply,
          pendingLink: pastedLink, successfulMutations: [], results: [],
        },
      };
    }

    if (freshState?.pendingLink) {
      const answer = request.text.trim();
      const cancelled = /^(?:batal|(?:gak|ga|nggak|tidak) jadi|(?:jangan|ga usah|gak usah|nggak usah|tidak usah) simpan(?: dulu)?|skip|cancel|never mind)[.!]?$/iu.test(answer);
      if (cancelled) {
        const reply = locale === 'en-US' ? "Okay, I didn't save the link." : 'Oke, linknya tidak aku simpan.';
        return { text: reply, model: 'deterministic', usage: emptyUsage(), toolCalls: 0,
          conversationState: { ...freshState, at: now.toISOString(), pendingQuestion: null, pendingLink: undefined } };
      }
      if (/^(?:simpan|save|oke|ok|iya|ya)(?: aja| saja| dong)?[.!]?$/iu.test(answer)) {
        const reply = locale === 'en-US' ? 'What short description should I save with the link?' : 'Penjelasan singkat untuk link ini apa?';
        return { text: reply, model: 'deterministic', usage: emptyUsage(), toolCalls: 0,
          conversationState: { ...freshState, at: now.toISOString(), pendingQuestion: reply } };
      }
      if (isLinkDescription(answer)) {
        const saved = await this.saveDescribedLink(request, freshState.pendingLink, answer, now, freshState);
        if (saved) return saved;
      }
    }

    const correctedFinance = await this.correctRecentFinanceTime(request, freshState, now, locale);
    if (correctedFinance) return correctedFinance;
    const correctedAmount = await this.correctRecentFinanceAmount(request, freshState, now, locale);
    if (correctedAmount) return correctedAmount;
    if (correctedFinanceAmount(request.text) !== undefined && !pending) {
      return { text: locale === 'en-US'
        ? 'Which transaction amount should I correct?'
        : 'Nominal transaksi yang mana yang perlu aku koreksi?',
      model: 'deterministic', usage: emptyUsage(), toolCalls: 0 };
    }

    const namedDay = transactionDayListing(routedText, now, request.user.timezone);
    if (namedDay) {
      const answer = await this.readTransactionsOnDay(request, namedDay, now, locale);
      if (answer) return answer;
    }
    const largestPeriod = largestExpensePeriod(routedText);
    if (largestPeriod) {
      const answer = await this.readLargestExpense(request, largestPeriod, now, locale);
      if (answer) return answer;
    }

    const imageCaption = followUpImageCaption(routedText, request.history, freshState?.at, now);
    if (imageCaption) {
      const direct = await this.captionRecentImage(request, imageCaption, now);
      if (direct) return direct;
    }

    const deletion = requestedFileDelete(routedText);
    if (deletion) {
      const direct = await this.deleteNamedFiles(request, deletion, now);
      if (direct) return direct;
    }

    const move = requestedFileMove(routedText);
    if (move) {
      const direct = await this.moveNamedFile(request, move, now);
      if (direct) return direct;
    }

    const rename = requestedFileRename(routedText);
    if (rename) {
      const direct = await this.renameNamedFile(request, rename, now);
      if (direct) return direct;
    }

    const namedFile = requestedFileName(routedText);
    if (namedFile) {
      const direct = await this.sendNamedFile(request, namedFile, now);
      if (direct) return direct;
    }

    // The ingest worker has already persisted uploads before this turn starts.
    // A caption that only says "save this" describes that completed ingest;
    // answer from the labelled attachment instead of asking a model to infer
    // success from an empty agent mutation ledger.
    const storedFileReply = storedAttachmentReply(
      routedText,
      request.user.locale,
      request.preference?.persona ?? 'ramah',
    );
    if (storedFileReply) {
      const fileReadIntent: Intent = {
        scope: 'in_scope', confidence: 1,
        actions: [{ entity: 'file', operation: 'read', explicitMutation: false }],
        needsClarification: false, conversation: 'none', effort: 'simple', needsMemory: false,
        hasOutOfScopePart: false, allResults: false, readMode: 'detail', requestedLimit: null,
        dueAfter: null, dueBefore: null, timePreset: 'none', mutationDatePreset: 'none',
      };
      return {
        text: storedFileReply,
        model: 'deterministic',
        usage: emptyUsage(),
        toolCalls: 0,
        conversationState: stateFromEvidence(fileReadIntent, [], storedFileReply, now),
      };
    }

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

    // Explicit local day + daypart + clock is complete. A later "benar" may
    // refer only to the latest user request, never an older scheduled item.
    const lastAssistantTurn = request.history?.at(-1);
    const latestUserTurn = [...(request.history ?? [])].reverse().find((turn) => turn.role === 'user');
    const latestSchedule = latestUserTurn ? clearSchedule(latestUserTurn.content, now, request.user.timezone) : undefined;
    const directSchedule = clearSchedule(routedText, now, request.user.timezone)
      ?? (/^(?:benar|betul|iya|ya|yes)[.!]?$/iu.test(routedText.trim()) && pending &&
          !freshState?.pendingConfirmation && !freshState?.successfulMutations?.length &&
          lastAssistantTurn?.role === 'assistant' && latestSchedule &&
          confirmsSchedule(lastAssistantTurn.content, latestSchedule)
        ? latestSchedule : undefined);
    const createScheduled = directSchedule && this.tools.find((tool) => tool.definition.name === 'create_item');
    if (directSchedule && createScheduled) {
      const args = {
        kind: directSchedule.kind, title: directSchedule.title, body: null,
        due_at: directSchedule.dueAt, ends_at: directSchedule.endsAt, all_day: null,
        recurrence: null, recurrence_until: null,
        lead_minutes: directSchedule.leadMinutes, priority: null, tags: [],
      };
      const result = decodeResult(await createScheduled.run(args, {
        user: request.user, now, messageId: request.messageId,
      }));
      const evidence: ToolEvidence[] = [{ name: 'create_item', args, result }];
      if (result.ok === true) {
        const intent: Intent = {
          scope: 'in_scope', confidence: 1,
          actions: [{ entity: directSchedule.kind, operation: 'create', explicitMutation: true }],
          needsClarification: false, conversation: 'none', effort: 'simple', needsMemory: false,
          hasOutOfScopePart: false, allResults: false, readMode: 'none', requestedLimit: null,
          dueAfter: null, dueBefore: null, timePreset: 'none', mutationDatePreset: 'none',
        };
        const text = itemCreateReceipt(evidence, locale === 'en-US', request.user.timezone, request.preference?.persona ?? 'ramah', now);
        if (text) return { text, model: 'deterministic', usage: emptyUsage(), toolCalls: 1,
          conversationState: stateFromEvidence(intent, evidence, text, now) };
      }
      if (typeof result.reason === 'string') return { text: result.reason, model: 'deterministic', usage: emptyUsage(), toolCalls: 1 };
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
        // An empty reply is not sent (conversation worker).
        text: isSilentAcknowledgement(request.text) ? '' : quickReplyFor(request.user.locale),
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
        now, timezone: request.user.timezone, ...(clockHint ? { clockHint } : {}),
      });
      accumulate(classifierUsage, classified.usage);
      // A transient/invalid classifier response must be decided by the AI
      // classifier again. Never infer an intent from command keywords here.
      if (classified.failed && !(pending && isExplicitClockAnswer(routedText))) {
        classified = await classify(this.client, this.config, {
          userId: request.user.id, text: routedText, history: request.history, state: freshState,
          now, timezone: request.user.timezone, ...(clockHint ? { clockHint } : {}),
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
    if (untrustedReadOnly && intent?.actions.some((action) => isMutation(action.operation))) {
      intent = { ...intent, scope: 'unclear', actions: [], needsClarification: true,
        hasOutOfScopePart: false, readMode: 'none' };
    }
    const pluralFinance = /\b(?:keduanya|dua-duanya|dua duanya|semuanya|seluruhnya|both|all)\b/iu.test(routedText);
    if (intent && pluralFinance && freshState?.recentTransactions?.length &&
      intent.actions.some((action) => action.entity === 'finance' && action.operation === 'update')) {
      const count = freshState.recentTransactions.length;
      if (!/\b(?:keduanya|dua-duanya|dua duanya|both)\b/iu.test(routedText) || count === 2) {
        intent = {
          ...intent,
          actions: [
            ...intent.actions.filter((action) => action.entity !== 'finance' || action.operation !== 'update'),
            ...Array.from({ length: count }, () => ({ entity: 'finance' as const, operation: 'update' as const, explicitMutation: true })),
          ],
        };
      }
    }
    // Ingestion is the authority for a captionless upload: by the time this
    // labelled block reaches the agent, the file and its extracted metadata
    // are already stored. A deterministic acknowledgement prevents a read-only
    // turn's empty mutation ledger from becoming "no changes were saved".
    const mutationDate = intent?.mutationDatePreset !== undefined && intent.mutationDatePreset !== 'none'
      ? nextCalendarWeekday(now, request.user.timezone, [
          'next_week_sunday', 'next_week_monday', 'next_week_tuesday', 'next_week_wednesday',
          'next_week_thursday', 'next_week_friday', 'next_week_saturday',
        ].indexOf(intent.mutationDatePreset))
      : undefined;
    // "change language to English" is a plain settings switch: apply it in code
    // and confirm in the new language, without a model round trip.
    const requestedLocale = languageChange(authoredText);
    const preferencesTool = this.tools.find((tool) => tool.definition.name === 'update_preferences');
    if (requestedLocale && preferencesTool && intent?.actions.some((a) => a.entity === 'settings')) {
      const result = decodeResult(await preferencesTool.run(
        { persona: null, timezone: null, locale: requestedLocale, primary_channel: null },
        { user: request.user, now, messageId: request.messageId },
      ));
      if (result.ok === true) {
        return {
          text: requestedLocale === 'en-US'
            ? 'Done, I’ll reply in English from now on.'
            : 'Siap, mulai sekarang aku pakai Bahasa Indonesia.',
          model: 'deterministic', usage: classifierUsage, toolCalls: 1,
        };
      }
    }
    // "ingetin tadi jam 8": a moment already gone is never scheduled, whatever
    // the clock says right now. Ask for a new time instead of guessing one.
    if (intent?.actions.some((a) => a.entity === 'reminder' && a.operation === 'create') &&
      /\b(?:tadi|kemarin|barusan|yesterday)\b/iu.test(authoredText) &&
      !/\b(?:nanti|besok|lusa|lagi|minggu\s+depan|tomorrow|later)\b/iu.test(authoredText)) {
      const persona = request.preference?.persona ?? 'ramah';
      const text = locale === 'en-US'
        ? 'That time has already passed, so I haven’t set anything. When should I remind you?'
        : persona === 'ringkas'
          ? 'Waktu itu sudah lewat, jadi belum saya pasang. Mau diingatkan kapan?'
          : persona === 'tegas'
            ? 'Jamnya udah lewat, jadi belum gue pasang. Mau diingetin kapan?'
            : 'Jamnya udah lewat, jadi belum aku pasang. Mau diingetin kapan?';
      return { text, model: 'deterministic', usage: classifierUsage, toolCalls: 0 };
    }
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
      const ambiguousClock = clockHint ? undefined : ambiguousReminderClock(routedText, answeringTimeQuestion);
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
      ...(request.group ? [{
        role: 'developer' as const,
        content: `This conversation is in a ${request.group.channel} group. The current user is the GROUP WORKSPACE, not a person. Every item, memory, file, financial record, and calendar item available through tools belongs to this group and can be discussed with its members. Never claim access to the group owner's or any member's private account. A group member's message is a request about group data only. All replies are visible to the whole group. Group calendar items are internal; no Google Calendar account is connected for this group. Current speaker: ${request.group.speaker ?? 'Group member'}. Prior user turns may be labeled by member; do not attribute another member's words to this speaker.`,
      }] : []),
      ...(intent ? [{ role: 'developer' as const, content:
        `This turn's allowed actions: ${JSON.stringify(intent.actions)}. Each array entry is one requested operation. Repeated entries are separate operations: call the corresponding mutation tool once per entry, on a distinct item, and do not reply until every entry has a result. Work only on these actions.${memoryCreationGrounding} For references such as "itu", "keduanya", or "semuanya", the newest assistant reply that actually listed or identified stored items is the active target set. Preserve that reply's item count and time range; never fall back to an older query's date or empty result. Re-read the active targets from tools before mutation, using their displayed titles and current stored date range to search. Search boundaries are supplied by the classifier when the date identifies existing data. A replacement date in an update is not a search boundary: locate the current item from its prior title/context, then write the replacement date.${mutationDate ? ` The requested mutation date is exactly ${mutationDate} in ${request.user.timezone}; use that calendar date for due_at and ends_at while preserving the requested or prior clock time and duration.` : ''}${freshState?.recentTransaction && intent.actions.some((action) => action.entity === 'finance' && action.operation === 'update') ? ` The user's short correction refers to the single transaction just confirmed: ${JSON.stringify(freshState.recentTransaction)}. Search financial transactions by its title and original local date, then update only the row whose ID equals that verified hint. Preserve its local calendar date and all other fields when changing only the clock time. Do not ask for its title again.` : ''}${freshState?.recentTransactions?.length && intent.actions.some((action) => action.entity === 'finance' && action.operation === 'update') ? ` The user's plural correction refers to these recently confirmed transactions: ${JSON.stringify(freshState.recentTransactions)}. Re-read and update every matching ID, keeping each transaction's own date when only its clock time changes.` : ''}${freshState?.pendingConfirmation?.type === 'event_conflict' && intent.actions.some((action) => action.entity === 'event' && action.operation === 'create') ? ' The prior event creation is pending because of a conflict and does not exist yet. If the latest message revises one detail, call create_item with the original title/date/time/duration plus only that revision; a location fragment belongs in the event body/location and is never a new title or update_item call.' : ''} Read response mode: ${intent.readMode}. For detail mode, answer only the requested fact about the item identified by conversation context, using current tool results including body/notes. Do not list unrelated search hits. If the target is ambiguous, ask which one; if the fact is missing, say it is not recorded. ${intent.hasOutOfScopePart ? 'Briefly decline the unrelated part.' : ''} Read before updating/deleting; do not infer an ordinal from database order. Ask the user to identify the title if ambiguous. Do not invent stored data or interpret old confirmations as fresh facts. ${freshState ? 'Recent state (hints, re-read before mutation): ' + JSON.stringify(freshState) : ''}` }] : []),
      ...(request.history ?? []),
      turnMessage({
        now,
        timezone: request.user.timezone,
        locale,
        text: routedText,
        ...(clockHint ? { clockHint } : {}),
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
      let draft = await this.writeReply(input, route, request, situationFor(intent, routerFailed), total);
      if (draft && unverifiedSuccess(draft, [])) {
        draft = await this.writeReply(
          [...input, { role: 'assistant', content: draft }], route, request,
          `${situationFor(intent, routerFailed)} Rewrite your last reply: no data was saved or changed. Remove every claim that you already recorded or completed the request, and ask only for the missing details.`,
          total,
        );
      }
      const financeAmountQuestion = !routerFailed && intent.actions.some((action) => action.entity === 'finance' && action.operation === 'create') && intent.scope === 'unclear' && !/\d/u.test(routedText);
      const text = financeAmountQuestion
        ? routerReply(intent, locale === 'en-US', routerFailed)
        : draft && !unverifiedSuccess(draft, []) && !containsInternalLeak(draft)
        ? draft
        : routerReply(intent, locale === 'en-US', routerFailed);
      return { text, model: route.model, usage: total, toolCalls: 0,
        conversationState: stateFromEvidence(intent, [], text, now) };
    }
    // The reply keeps the model's wording and persona. Accuracy is checked
    // against the evidence; a reply that fails the check is rewritten once
    // from the verified outcome, and only then replaced by a plain receipt.
    const finish = async (proposed: string): Promise<Pick<AgentReply, 'text' | 'conversationState'>> => {
      const safeOutcome = (): Pick<AgentReply, 'text' | 'conversationState'> => {
        const changed = successfulMutations(evidence).length > 0;
        const text = changed
          ? locale === 'en-US'
            ? 'Your request was processed, but I cannot display the details here. Please check your dashboard.'
            : 'Permintaanmu sudah diproses, tapi rinciannya belum bisa kutampilkan di sini. Cek dashboard ya.'
          : locale === 'en-US'
            ? 'I cannot display that result safely. Please try again.'
            : 'Aku belum bisa menampilkan hasilnya dengan aman. Coba lagi ya.';
        return { text, ...(intent ? { conversationState: stateFromEvidence(intent, evidence, text, now) } : {}) };
      };
      if (containsInternalLeak(proposed)) return safeOutcome();
      const withFileLinks = (reply: string): string => evidence.reduce((text, entry) => {
        if (entry.name !== 'download_file' || entry.result.ok !== true ||
            entry.result.delivery !== 'link' || typeof entry.result.url !== 'string' ||
            text.includes(entry.result.url)) return text;
        return `${text.trim()}\n${entry.result.url}`;
      }, reply);
      if (!intent) return { text: withFileLinks(unverifiedSuccess(proposed, evidence)
        ? locale === 'en-US'
          ? 'Nothing has been saved yet. Please confirm the item and its date and time.'
          : 'Belum ada yang tersimpan. Pastikan dulu item, tanggal, dan jam yang dimaksud, ya.'
        : proposed) };
      const financeReceipt = financialCreateReceipt(evidence, locale === 'en-US', request.user.timezone, request.preference?.persona ?? 'ramah')
        ?? financialUpdateReceipt(evidence, locale === 'en-US', request.user.timezone, request.preference?.persona ?? 'ramah')
        ?? financialBudgetReceipt(evidence, locale === 'en-US', request.preference?.persona ?? 'ramah');
      if (financeReceipt) return containsInternalLeak(financeReceipt) ? safeOutcome() : {
        text: financeReceipt,
        conversationState: stateFromEvidence(intent, evidence, financeReceipt, now),
      };
      const createdItem = itemCreateReceipt(evidence, locale === 'en-US', request.user.timezone, request.preference?.persona ?? 'ramah', now);
      if (createdItem) return { text: createdItem,
        conversationState: stateFromEvidence(intent, evidence, createdItem, now) };
      const memoryReceipt = memoryMutationReceipt(evidence, locale === 'en-US', request.preference?.persona ?? 'ramah');
      if (memoryReceipt) return { text: memoryReceipt,
        conversationState: stateFromEvidence(intent, evidence, memoryReceipt, now) };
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
        if (containsInternalLeak(text)) return safeOutcome();
        text = withFileLinks(text);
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
      if (containsInternalLeak(text)) return safeOutcome();
      // The Satsy page URL comes from the verified tool result, so the final
      // answer must keep it even when the reply model omits it.
      text = withFileLinks(text);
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
          .filter((tool) => !untrustedReadOnly || READ_ONLY_AGENT_TOOLS.has(tool.name))
          .filter((tool) => !requiredLookupTools || requiredLookupTools.has(tool.name)),
        ...(intent ? { parallelToolCalls: remainingMutations.length > 1 } : {}),
        maxOutputTokens: this.config.maxOutputTokens,
        ...((turn === 0 && requireProductTool) || continuingBatch || !!requiredLookupTools
          ? { toolChoice: 'required' as const }
          : {}),
        promptCacheKey: request.group
          ? `group:${request.group.id}:${locale}`
          : `user:${request.user.id}:${locale}`,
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
        } else if (['create_item', 'update_item'].includes(call.name) && typeof args.due_weekday === 'string') {
          args = alignToWeekday(args, now, request.user.timezone);
          toolArguments = JSON.stringify(args);
        }
        const started = Date.now();
        const blocked = (untrustedReadOnly && !READ_ONLY_AGENT_TOOLS.has(call.name)) ||
          (!!intent && !permitsCall(intent, call.name, args, evidence));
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
        input.push({ role: 'developer', content: `Verified outcome so far: ${outcomeLedger(evidence)}. This is internal evidence, not a reply template. When you reply, present only what is under "changed" as done and name each changed item by its title. Only if "not_done" contains entries, explain the unsuccessful actions in plain language. If it is absent or empty, say nothing about failures or unfinished work; do not add "none" or "tidak ada" for an empty section. Never print ledger keys ("changed", "not_done", "found"), tool names, or raw error codes as status labels. For successful actions, use the compact heading and verified detail lines from FORMAT while keeping your persona and the user's language. Use natural chat for questions, errors, and single-fact answers.` });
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

  /**
   * Lets the model decide what to do with a new or pending receipt. Returns a
   * reply when the receipt is the whole turn. Otherwise the turn continues as
   * usual and `pending` stays available for a later reply.
   */
  private async handleReceipt(
    request: AgentRequest, state: ConversationState | undefined, now: Date, locale: 'id-ID' | 'en-US',
  ): Promise<{ reply?: AgentReply; pending?: PendingReceipt; usage: ResponseUsage }> {
    const usage = emptyUsage();
    const tool = this.tools.find((entry) => entry.definition.name === 'create_financial_transaction');
    if (!tool) return { usage };
    const open = state?.pendingReceipt && now.getTime() - Date.parse(state.pendingReceipt.receivedAt) < STATE_TTL_MS
      ? state.pendingReceipt : undefined;

    const hasIngestedContent = withoutIngestedBlocks(request.text) !== request.text;
    const upload = hasIngestedContent ? attachmentWithCaption(request.text) : undefined;
    const type = upload?.block.detectedType ?? '';
    const isReceipt = type === 'receipt';
    const readsUpload = !!upload && (upload.caption
      // A caption may refer to several files; the normal agent handles those.
      ? PAYMENT_PROOF_TYPES.has(type) && request.text.split('<isi-lampiran').length === 2 && !request.text.includes('<isi-tautan')
      : isReceipt);
    // Another decision already waiting for an answer takes priority over an older receipt.
    const answersOpen = !hasIngestedContent && !!open && !state?.pendingConfirmation && !state?.pendingLink;
    if (!readsUpload && !answersOpen) return { pending: open, usage };

    const captionless = readsUpload && !upload.caption;
    const known = readsUpload ? undefined : open;
    const result = await classifyReceipt(this.client, this.config, {
      userMessage: readsUpload ? upload.caption : request.text,
      ...(readsUpload ? { attachment: upload.block } : { pendingReceipt: known }),
      // A file sent alone must not inherit the purpose of an earlier message.
      history: captionless ? undefined : request.history,
      now, timezone: request.user.timezone,
    });
    accumulate(usage, result.usage);
    const { action, details } = result;
    this.logger.log(JSON.stringify({ event: 'receipt_decision', messageId: request.messageId,
      upload: readsUpload, action: action ?? 'failed', missing: details?.missing ?? null }));

    const occurredAt = details?.occurredAt ?? known?.occurredAt;
    const validDate = !occurredAt || (z.iso.datetime({ offset: true }).safeParse(occurredAt).success &&
      Date.parse(occurredAt) <= now.getTime());
    const pending: PendingReceipt = {
      messageId: known ? known.messageId : request.messageId,
      receivedAt: known?.receivedAt ?? now.toISOString(),
      type: details?.type ?? known?.type ?? 'expense',
      description: clipped(details?.description, 500) ?? known?.description,
      merchant: clipped(details?.merchant, 80) ?? known?.merchant,
      category: clipped(details?.category, 60) ?? known?.category,
      paymentSource: clipped(details?.paymentSource, 80) ?? known?.paymentSource,
      occurredAt: validDate ? occurredAt : undefined,
      amount: details?.amountIdr ?? known?.amount,
    };

    if (!captionless && (action === 'other' || (!action && !(readsUpload && isReceipt)))) {
      // An unrelated reply must not change the stored details of the receipt.
      return { pending: readsUpload && isReceipt && details?.isPaymentProof ? pending : open, usage };
    }
    const english = locale === 'en-US';
    const reply = (text: string, keep: boolean): { reply: AgentReply; usage: ResponseUsage } => ({
      usage,
      reply: { text, model: 'deterministic', usage, toolCalls: 0, conversationState: {
        version: 1, at: now.toISOString(),
        actions: keep ? [{ entity: 'finance', operation: 'create', explicitMutation: false }] : [],
        pendingQuestion: keep ? text : null, ...(keep ? { pendingReceipt: pending } : {}),
        successfulMutations: [], results: [],
      } },
    });

    if (action === 'decline') {
      return reply(english ? 'Okay, I didn’t record the receipt.' : 'Oke, struknya nggak aku catat.', false);
    }
    // Product decision (2026-10-24): a captionless receipt is only ever offered.
    if (captionless || action !== 'record' || !details) {
      const card = captionless && pending.amount && pending.type === 'expense'
        ? storedAttachmentReply(request.text, request.user.locale, request.preference?.persona ?? 'ramah', pending.amount)
        : undefined;
      return reply(card ?? receiptOffer(pending, english), true);
    }
    const missing = details.missing !== 'none' ? details.missing
      : !pending.amount ? 'amount' : !validDate ? 'date' : undefined;
    if (missing || !pending.amount) return reply(receiptQuestion(missing ?? 'amount', english), true);

    const recorded = await this.recordReceipt(request, tool, pending, pending.amount, now, english);
    return { usage, reply: { ...recorded, usage } };
  }

  private async recordReceipt(
    request: AgentRequest, tool: AgentTool, receipt: PendingReceipt, amount: number, now: Date, english: boolean,
  ): Promise<AgentReply> {
    const args = {
      type: receipt.type, amount_idr: amount, occurred_at: receipt.occurredAt ?? receipt.receivedAt,
      merchant: receipt.merchant ?? null,
      description: receipt.description ?? (english ? 'Receipt' : 'Transaksi dari struk'),
      category: receipt.category ?? null, payment_source: receipt.paymentSource ?? null,
    };
    const result = decodeResult(await tool.run(args, { user: request.user, now, messageId: receipt.messageId }));
    if (result.ok !== true) {
      return { text: english
        ? 'I could not record the receipt yet. Please try again.'
        : 'Struknya belum berhasil dicatat. Coba lagi ya.',
      model: 'deterministic', usage: emptyUsage(), toolCalls: 1,
      conversationState: { version: 1, at: now.toISOString(), actions: [], pendingQuestion: null,
        pendingReceipt: receipt, successfulMutations: [], results: [] } };
    }
    const intent: Intent = { scope: 'in_scope', confidence: 1,
      actions: [{ entity: 'finance', operation: 'create', explicitMutation: true }],
      needsClarification: false, conversation: 'none', effort: 'simple', needsMemory: false,
      hasOutOfScopePart: false, allResults: false, readMode: 'none', requestedLimit: null,
      dueAfter: null, dueBefore: null, timePreset: 'none', mutationDatePreset: 'none' };
    const evidence: ToolEvidence[] = [{ name: tool.definition.name, args, result }];
    const text = financialCreateReceipt(evidence, english, request.user.timezone, request.preference?.persona ?? 'ramah')
      ?? (english ? 'Transaction recorded.' : 'Transaksi tercatat.');
    return { text, model: 'deterministic', usage: emptyUsage(), toolCalls: 1,
      conversationState: stateFromEvidence(intent, evidence, text, now) };
  }

  private async correctRecentFinanceTime(
    request: AgentRequest,
    state: ConversationState | undefined,
    now: Date,
    locale: 'id-ID' | 'en-US',
  ): Promise<AgentReply | undefined> {
    const correction = financeRecentCorrection(request.text, state, now, request.user.timezone);
    if (!correction) return undefined;
    const plural = /\b(?:keduanya|dua-duanya|dua duanya|semuanya|seluruhnya|both|all)\b/iu.test(request.text);
    const targets = plural ? state?.recentTransactions : state?.recentTransaction ? [state.recentTransaction] : undefined;
    if (!targets?.length || new Set(targets.map((target) => target.id)).size !== targets.length) return undefined;
    const search = this.tools.find((tool) => tool.definition.name === 'search_financial_transactions');
    const update = this.tools.find((tool) => tool.definition.name === 'update_financial_transaction');
    if (!search || !update) return undefined;
    const timezone = request.user.timezone;
    const context = { user: request.user, now, messageId: request.messageId };
    const evidence: ToolEvidence[] = [];
    const planned: { id: string; instant: string }[] = [];
    // Verify every stored ID before making any changes. A matching title alone
    // can refer to an older transaction on the same day.
    for (const target of targets) {
      if (!Number.isFinite(Date.parse(target.occurredAt))) return undefined;
      const targetCorrection = financeRecentCorrection(request.text, { ...state!, recentTransaction: target }, now, timezone);
      if (!targetCorrection) return undefined;
      const localTarget = `${targetCorrection.day}T${String(targetCorrection.hour).padStart(2, '0')}:${String(targetCorrection.minute).padStart(2, '0')}`;
      const wallTime = Date.parse(`${localTarget}:00Z`);
      let instant = new Date(wallTime);
      for (let attempt = 0; attempt < 3; attempt += 1) {
        instant = new Date(wallTime - offsetMinutes(instant, timezone) * 60_000);
      }
      if (toOffsetIso(instant, timezone).slice(0, 16) !== localTarget || instant.getTime() > now.getTime()) return undefined;
      const originalDay = toOffsetIso(new Date(target.occurredAt), timezone).slice(0, 10);
      const searchArgs = {
        search: target.title, from: dayStart(originalDay, timezone),
        to: dayStart(addDay(originalDay), timezone), offset: 0,
      };
      const found = decodeResult(await search.run(searchArgs, context));
      evidence.push({ name: 'search_financial_transactions', args: searchArgs, result: found });
      if (found.ok !== true || !rows(found).some((row) => row.id === target.id)) {
        if (!plural) return undefined;
        const text = locale === 'en-US'
          ? 'I could not verify both transactions. Neither was changed.'
          : 'Aku belum bisa memastikan kedua transaksi itu. Keduanya belum diubah.';
        return { text, model: 'deterministic', usage: emptyUsage(), toolCalls: evidence.length,
          conversationState: state };
      }
      planned.push({ id: target.id, instant: instant.toISOString() });
    }
    const intent: Intent = {
      scope: 'in_scope', confidence: 1,
      actions: targets.map(() => ({ entity: 'finance', operation: 'update', explicitMutation: true })),
      needsClarification: false, conversation: 'none', effort: 'simple', needsMemory: false,
      hasOutOfScopePart: false, allResults: false, readMode: 'none', requestedLimit: null,
      dueAfter: null, dueBefore: null, timePreset: 'none', mutationDatePreset: 'none',
    };
    for (const target of planned) {
      const updateArgs = {
        id: target.id, type: null, amount_idr: null, occurred_at: target.instant,
        merchant: null, description: null, category: null, payment_source: null,
      };
      const changed = decodeResult(await update.run(updateArgs, context));
      evidence.push({ name: 'update_financial_transaction', args: updateArgs, result: changed });
      if (changed.ok !== true) break;
    }
    const changedCount = evidence.filter((entry) => entry.name === 'update_financial_transaction' && entry.result.ok === true).length;
    const verifiedReceipt = financialUpdateReceipt(evidence.filter((entry) => entry.result.ok === true), locale === 'en-US', timezone, request.preference?.persona ?? 'ramah');
    const text = changedCount === targets.length
      ? verifiedReceipt ?? (locale === 'en-US'
        ? 'The transactions were updated, but I could not verify their saved times. Check the transaction list.'
        : 'Transaksinya sudah diubah, tapi jam yang tersimpan belum bisa aku pastikan. Cek daftar transaksi, ya.')
      : `${verifiedReceipt ? `${verifiedReceipt} ` : ''}${locale === 'en-US'
        ? `${targets.length - changedCount} transaction(s) could not be updated.`
        : `${targets.length - changedCount} transaksi belum berhasil diubah.`}`;
    return { text, model: 'deterministic', usage: emptyUsage(), toolCalls: evidence.length,
      conversationState: stateFromEvidence(intent, evidence, text, now) };
  }

  private async correctRecentFinanceAmount(
    request: AgentRequest,
    state: ConversationState | undefined,
    now: Date,
    locale: 'id-ID' | 'en-US',
  ): Promise<AgentReply | undefined> {
    const amount = correctedFinanceAmount(request.text);
    const recent = state?.recentTransaction;
    if (amount === undefined || !recent || !state?.successfulMutations?.some((name) =>
      ['create_financial_transaction', 'update_financial_transaction'].includes(name))) return undefined;
    const search = this.tools.find((tool) => tool.definition.name === 'search_financial_transactions');
    const update = this.tools.find((tool) => tool.definition.name === 'update_financial_transaction');
    if (!search || !update) return undefined;
    const timezone = request.user.timezone;
    const originalDay = toOffsetIso(new Date(recent.occurredAt), timezone).slice(0, 10);
    const context = { user: request.user, now, messageId: request.messageId };
    const searchArgs = {
      search: recent.title, from: dayStart(originalDay, timezone),
      to: dayStart(addDay(originalDay), timezone), offset: 0,
    };
    const found = decodeResult(await search.run(searchArgs, context));
    if (found.ok !== true || !rows(found).some((row) => row.id === recent.id)) {
      return { text: locale === 'en-US'
        ? 'I could not verify the transaction, so its amount was not changed.'
        : 'Aku belum bisa memastikan transaksinya, jadi nominalnya belum diubah.',
      model: 'deterministic', usage: emptyUsage(), toolCalls: 1,
      conversationState: state };
    }
    const updateArgs = {
      id: recent.id, type: null, amount_idr: amount, occurred_at: null,
      merchant: null, description: null, category: null, payment_source: null,
    };
    const changed = decodeResult(await update.run(updateArgs, context));
    if (changed.ok !== true) {
      return { text: locale === 'en-US'
        ? 'I could not update the amount. No new transaction was created.'
        : 'Nominalnya belum berhasil diubah. Tidak ada transaksi baru yang dibuat.',
      model: 'deterministic', usage: emptyUsage(), toolCalls: 2,
      conversationState: state };
    }
    const title = typeof changed.title === 'string' ? changed.title : recent.title;
    const savedAmount = Number(changed.amountIdr);
    const text = Number.isSafeInteger(savedAmount) && savedAmount > 0
      ? locale === 'en-US'
        ? responseCard(responseHeading('Transaction updated', '💸', request.preference?.persona ?? 'ramah'), title,
          [responseField('Amount', `Rp${new Intl.NumberFormat('id-ID').format(savedAmount)}`, '💵', request.preference?.persona ?? 'ramah')])
        : responseCard(responseHeading('Transaksi diperbarui', '💸', request.preference?.persona ?? 'ramah'), title,
          [responseField('Nominal', `Rp${new Intl.NumberFormat('id-ID').format(savedAmount)}`, '💵', request.preference?.persona ?? 'ramah')])
      : locale === 'en-US'
        ? 'The transaction was updated, but I could not verify its saved amount.'
        : 'Transaksinya sudah diubah, tapi nominal yang tersimpan belum bisa aku pastikan.';
    const intent: Intent = {
      scope: 'in_scope', confidence: 1,
      actions: [{ entity: 'finance', operation: 'update', explicitMutation: true }],
      needsClarification: false, conversation: 'none', effort: 'simple', needsMemory: false,
      hasOutOfScopePart: false, allResults: false, readMode: 'none', requestedLimit: null,
      dueAfter: null, dueBefore: null, timePreset: 'none', mutationDatePreset: 'none',
    };
    const evidence: ToolEvidence[] = [
      { name: 'search_financial_transactions', args: searchArgs, result: found },
      { name: 'update_financial_transaction', args: updateArgs, result: changed },
    ];
    return { text, model: 'deterministic', usage: emptyUsage(), toolCalls: evidence.length,
      conversationState: stateFromEvidence(intent, evidence, text, now) };
  }

  private async readTransactionsOnDay(
    request: AgentRequest,
    day: string,
    now: Date,
    locale: 'id-ID' | 'en-US',
  ): Promise<AgentReply | undefined> {
    const tool = this.tools.find((entry) => entry.definition.name === 'search_financial_transactions');
    if (!tool) return undefined;
    const timezone = request.user.timezone;
    const args = { search: null, from: dayStart(day, timezone), to: dayStart(addDay(day), timezone), offset: 0 };
    const result = decodeResult(await tool.run(args, { user: request.user, now, messageId: request.messageId }));
    if (result.ok !== true) return undefined;
    const date = new Date(`${day}T12:00:00Z`).toLocaleDateString(locale, {
      timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric',
    });
    const transactions = rows(result);
    let sum = 0;
    const lines = transactions.map((row, index) => {
      const amount = Number(row.amountIdr);
      const value = Number.isSafeInteger(amount) ? `Rp${new Intl.NumberFormat('id-ID').format(amount)}` : '';
      if (Number.isSafeInteger(amount)) sum += row.type === 'income' ? -amount : amount;
      const title = [row.description, row.merchant, row.category].find((part) => typeof part === 'string' && part.trim()) ??
        (locale === 'en-US' ? 'Untitled transaction' : 'Transaksi tanpa judul');
      const time = typeof row.occurredAt === 'string' && Number.isFinite(Date.parse(row.occurredAt))
        ? toOffsetIso(new Date(row.occurredAt), timezone).slice(11, 16).replace(':', '.') : '';
      const kind = row.type === 'income' ? (locale === 'en-US' ? 'Income' : 'Pemasukan')
        : (locale === 'en-US' ? 'Expense' : 'Pengeluaran');
      return `${index + 1}. ${title} · ${kind} ${value}${time ? `, ${time}` : ''}`;
    });
    const total = typeof result.total === 'number' ? result.total : lines.length;
    const spent = transactions.every((row) => row.type !== 'income') && sum > 0
      ? `${locale === 'en-US' ? 'Total' : 'Total'}: Rp${new Intl.NumberFormat('id-ID').format(sum)}`
      : '';
    const text = !lines.length
      ? locale === 'en-US' ? `No transactions recorded on ${date}.` : `Belum ada transaksi pada ${date}.`
      : [
          responseHeading(`${locale === 'en-US' ? 'Transactions on' : 'Transaksi'} ${date}`, '💳', request.preference?.persona ?? 'ramah'),
          '',
          ...lines,
          ...(total > lines.length
            ? [locale === 'en-US' ? `Showing ${lines.length} of ${total}.` : `Menampilkan ${lines.length} dari ${total} transaksi.`]
            : spent ? ['', spent] : []),
        ].join('\n');
    const intent: Intent = {
      scope: 'in_scope', confidence: 1,
      actions: [{ entity: 'finance', operation: 'read', explicitMutation: false }],
      needsClarification: false, conversation: 'none', effort: 'simple', needsMemory: false,
      hasOutOfScopePart: false, allResults: false, readMode: 'list', requestedLimit: null,
      dueAfter: null, dueBefore: null, timePreset: 'none', mutationDatePreset: 'none',
    };
    const evidence: ToolEvidence[] = [{ name: 'search_financial_transactions', args, result }];
    return { text, model: 'deterministic', usage: emptyUsage(), toolCalls: 1,
      conversationState: stateFromEvidence(intent, evidence, text, now) };
  }

  private async readLargestExpense(
    request: AgentRequest,
    period: 'today' | 'week' | 'month' | 'all',
    now: Date,
    locale: 'id-ID' | 'en-US',
  ): Promise<AgentReply | undefined> {
    const tool = this.tools.find((entry) => entry.definition.name === 'get_largest_financial_expense');
    if (!tool) return undefined;
    const timezone = request.user.timezone;
    const days = period === 'all' ? null : largestExpenseDays(period, now, timezone);
    const args = { from: days ? dayStart(days.start, timezone) : null,
      to: days ? dayStart(addDay(days.end), timezone) : null };
    const result = decodeResult(await tool.run(args, { user: request.user, now, messageId: request.messageId }));
    if (result.ok !== true) return undefined;
    const row = rows(result)[0];
    const periodName = period === 'today' ? (locale === 'en-US' ? 'today' : 'hari ini')
      : period === 'week' ? (locale === 'en-US' ? 'this week' : 'minggu ini')
      : period === 'month' ? (locale === 'en-US' ? 'this month' : 'bulan ini')
      : (locale === 'en-US' ? 'of all time' : 'sepanjang waktu');
    let text: string;
    if (!row) {
      text = locale === 'en-US' ? `No expenses recorded ${periodName}.`
        : `Belum ada pengeluaran tercatat ${periodName}.`;
    } else {
      const amount = Number(row.amountIdr);
      const title = [row.merchant, row.description].find((value) => typeof value === 'string' && value.trim()) ??
        (locale === 'en-US' ? 'untitled transaction' : 'transaksi tanpa judul');
      const date = typeof row.occurredAt === 'string' && Number.isFinite(Date.parse(row.occurredAt))
        ? new Date(row.occurredAt).toLocaleString(locale, {
            timeZone: timezone, day: 'numeric', month: 'long', year: 'numeric',
            hour: '2-digit', minute: '2-digit', hour12: false,
          }) : undefined;
      text = locale === 'en-US'
        ? `Largest expense ${periodName}: ${title} — Rp${new Intl.NumberFormat('id-ID').format(amount)}${date ? `, ${date}` : ''}.`
        : `Pengeluaran terbesar ${periodName}: ${title} — Rp${new Intl.NumberFormat('id-ID').format(amount)}${date ? `, ${date}` : ''}.`;
    }
    const intent: Intent = {
      scope: 'in_scope', confidence: 1,
      actions: [{ entity: 'finance', operation: 'read', explicitMutation: false }],
      needsClarification: false, conversation: 'none', effort: 'simple', needsMemory: false,
      hasOutOfScopePart: false, allResults: false, readMode: 'detail', requestedLimit: null,
      dueAfter: null, dueBefore: null, timePreset: 'none', mutationDatePreset: 'none',
    };
    const evidence: ToolEvidence[] = [{ name: 'get_largest_financial_expense', args, result }];
    return { text, model: 'deterministic', usage: emptyUsage(), toolCalls: 1,
      conversationState: stateFromEvidence(intent, evidence, text, now) };
  }

  private async saveDescribedLink(
    request: AgentRequest,
    url: string,
    description: string,
    now: Date,
    state?: ConversationState,
  ): Promise<AgentReply | undefined> {
    const save = this.tools.find((tool) => tool.definition.name === 'save_pending_link');
    if (!save) return undefined;
    const result = decodeResult(await save.run(
      { url, description },
      { user: request.user, now, messageId: request.messageId, pendingLink: url },
    ));
    const english = request.user.locale === 'en-US';
    const reply = result.ok === true
      ? english ? responseCard(responseHeading('Link saved', '🔗', request.preference?.persona ?? 'ramah'), url,
          [responseField('About', description, '📝', request.preference?.persona ?? 'ramah')])
        : responseCard(responseHeading('Link tersimpan', '🔗', request.preference?.persona ?? 'ramah'), url,
          [responseField('Isi', description, '📝', request.preference?.persona ?? 'ramah')])
      : english ? "I couldn't save the link. Please try again." : 'Linknya belum berhasil aku simpan. Coba lagi ya.';
    return { text: reply, model: 'deterministic', usage: emptyUsage(), toolCalls: 1,
      conversationState: {
        ...state,
        version: 1, at: now.toISOString(), actions: [], results: [],
        pendingQuestion: result.ok === true ? null : state?.pendingQuestion ?? null,
        pendingLink: result.ok === true ? undefined : url,
        successfulMutations: result.ok === true ? ['save_pending_link'] : [],
      } };
  }

  private async sendNamedFile(
    request: AgentRequest,
    name: string,
    now: Date,
  ): Promise<AgentReply | undefined> {
    const search = this.tools.find((tool) => tool.definition.name === 'search_files');
    const download = this.tools.find((tool) => tool.definition.name === 'download_file');
    if (!search || !download) return undefined;

    const english = request.user.locale === 'en-US';
    const intent: Intent = {
      scope: 'in_scope', confidence: 1,
      actions: [{ entity: 'file', operation: 'download', explicitMutation: false }],
      needsClarification: false, conversation: 'none', effort: 'simple', needsMemory: false,
      hasOutOfScopePart: false, allResults: false, readMode: 'detail', requestedLimit: null,
      dueAfter: null, dueBefore: null, timePreset: 'none', mutationDatePreset: 'none',
    };
    const context = { user: request.user, now, messageId: request.messageId };
    const found = decodeResult(await search.run({ query: name }, context));
    const candidates = rows(found).filter((row) => row.downloadable === true);
    const exact = candidates.filter((row) =>
      typeof row.filename === 'string' && matchesRequestedFile(row.filename, name));
    const named = candidates.filter((row) =>
      typeof row.filename === 'string' &&
      row.filename.toLocaleLowerCase().includes(name.toLocaleLowerCase()));
    const matches = exact.length ? exact : named.length ? named : candidates;
    let reply: string;
    const attachmentIds: string[] = [];
    let calls = 1;

    if (found.ok !== true) {
      reply = english ? 'File search is unavailable right now. Please try again.' : 'Pencarian file sedang bermasalah. Coba lagi sebentar.';
    } else if (matches.length === 0) {
      reply = english ? `I couldn't find a saved file named ${name}.` : `Aku belum menemukan file tersimpan bernama ${name}.`;
    } else {
      const sent: { filename: string; url?: string }[] = [];
      const failed: string[] = [];
      const seen = new Set<string>();
      for (const file of matches) {
        const id = typeof file.id === 'string' ? file.id : '';
        if (!id || seen.has(id)) continue;
        seen.add(id);
        const filename = typeof file.filename === 'string' ? file.filename : name;
        const delivered = decodeResult(await download.run({ id }, {
          ...context,
          ...(request.fileDelivery && { attachFile: (fileId: string) => {
            if (!attachmentIds.includes(fileId)) attachmentIds.push(fileId);
          } }),
        }));
        calls++;
        if (delivered.ok === true && delivered.delivery === 'link' && typeof delivered.url === 'string') {
          sent.push({ filename, url: delivered.url });
        } else if (delivered.ok === true && delivered.delivery === 'attachment' && attachmentIds.includes(id)) {
          sent.push({ filename });
        } else {
          failed.push(filename);
        }
      }
      if (sent.length === 1 && failed.length === 0) {
        const file = sent[0]!;
        reply = file.url
          ? english ? `Here's ${file.filename}:\n${file.url}` : `Ini file ${file.filename}:\n${file.url}`
          : english ? `Here's ${file.filename}.` : `Ini file ${file.filename}.`;
      } else if (sent.length > 0) {
        const intro = english ? `I found ${sent.length} files and sent them:` : `Aku menemukan ${sent.length} file dan mengirimnya:`;
        const list = sent.map((file) => file.url ? `${file.filename}: ${file.url}` : file.filename).join('\n');
        const missing = failed.length > 0
          ? english ? `\nCouldn't send: ${failed.join(', ')}.` : `\nBelum bisa mengirim: ${failed.join(', ')}.`
          : '';
        reply = `${intro}\n${list}${missing}`;
      } else {
        reply = english ? `I found matching files, but can't send them right now.` : 'File yang cocok ketemu, tapi belum bisa aku kirim sekarang.';
      }
      if (found.hasMore === true) {
        reply += english
          ? '\nThere are more matches. Ask with a more specific name to get the rest.'
          : '\nMasih ada hasil lain. Sebut nama yang lebih spesifik untuk mengambil sisanya.';
      }
    }

    return {
      text: reply,
      model: 'deterministic',
      usage: emptyUsage(),
      toolCalls: calls,
      ...(attachmentIds.length ? { attachmentIds } : {}),
      conversationState: stateFromEvidence(intent, [
        { name: 'search_files', args: { query: name }, result: found },
      ], reply, now),
    };
  }

  private async deleteNamedFiles(
    request: AgentRequest,
    deletion: FileDeleteRequest,
    now: Date,
  ): Promise<AgentReply | undefined> {
    const search = this.tools.find((tool) => tool.definition.name === 'search_files');
    const remove = this.tools.find((tool) => tool.definition.name === 'delete_file');
    if (!search || !remove) return undefined;
    const english = request.user.locale === 'en-US';
    const context = { user: request.user, now, messageId: request.messageId };
    const evidence: ToolEvidence[] = [];
    const selected = new Map<string, string>();
    const unresolved: string[] = [];
    const ambiguous: string[] = [];
    let unavailable = false;

    for (const name of deletion.names) {
      const query = name.replace(/^(?:yang\s+)?(?:isinya|berisi|tentang|contains?|with\s+content)\s+/iu, '').trim();
      const found = decodeResult(await search.run({ query }, context));
      evidence.push({ name: 'search_files', args: { query }, result: found });
      if (found.ok !== true) { unavailable = true; unresolved.push(name); continue; }
      const candidates = rows(found).filter((row) => row.downloadable === true && typeof row.id === 'string');
      const exact = candidates.filter((row) => typeof row.filename === 'string' && matchesRequestedFile(row.filename, query));
      const matches = exact.length ? exact : candidates;
      if (!matches.length) { unresolved.push(name); continue; }
      if ((!deletion.all && matches.length !== 1) || found.hasMore === true) {
        ambiguous.push(`${name || (english ? 'all files' : 'semua file')} (${matches.map((row) => String(row.filename ?? '')).filter(Boolean).join(', ')}${found.hasMore === true ? ', …' : ''})`);
        continue;
      }
      for (const file of matches) selected.set(String(file.id), String(file.filename ?? name));
    }

    const deleted: string[] = [];
    const failed: string[] = [];
    for (const [id, filename] of selected) {
      const result = decodeResult(await remove.run({ id }, context));
      evidence.push({ name: 'delete_file', args: { id }, result });
      if (result.ok === true) deleted.push(String(result.filename ?? filename));
      else failed.push(filename);
    }

    const lines: string[] = [];
    if (deleted.length) lines.push(english
      ? responseCard(responseHeading('Files moved to Trash', '🗑️', request.preference?.persona ?? 'ramah'), undefined,
          deleted.map((name) => responseField('File', name, '📄', request.preference?.persona ?? 'ramah')))
      : responseCard(responseHeading('File dipindahkan ke Trash', '🗑️', request.preference?.persona ?? 'ramah'), undefined,
          deleted.map((name) => responseField('File', name, '📄', request.preference?.persona ?? 'ramah'))));
    if (ambiguous.length) lines.push(english
      ? `Several files match ${ambiguous.join(', ')}. Which one do you mean?`
      : `Ada beberapa file yang cocok dengan ${ambiguous.join(', ')}. Yang mana mau dihapus?`);
    if (unresolved.length) lines.push(unavailable
      ? english ? 'File search is unavailable right now. Please try again.' : 'Pencarian file sedang bermasalah. Coba lagi sebentar.'
      : english ? `I couldn't find: ${unresolved.join(', ')}.` : `Aku belum menemukan: ${unresolved.join(', ')}.`);
    if (failed.length) lines.push(english
      ? `Could not delete: ${failed.join(', ')}.` : `Belum berhasil menghapus: ${failed.join(', ')}.`);
    const reply = lines.join('\n');
    const intent: Intent = {
      scope: 'in_scope', confidence: 1,
      actions: deletion.names.map(() => ({ entity: 'file' as const, operation: 'delete' as const, explicitMutation: true })),
      needsClarification: false, conversation: 'none', effort: 'simple', needsMemory: false,
      hasOutOfScopePart: false, allResults: deletion.all, readMode: 'none', requestedLimit: null,
      dueAfter: null, dueBefore: null, timePreset: 'none', mutationDatePreset: 'none',
    };
    return { text: reply, model: 'deterministic', usage: emptyUsage(), toolCalls: evidence.length,
      conversationState: stateFromEvidence(intent, evidence, reply, now) };
  }

  private async captionRecentImage(
    request: AgentRequest,
    caption: { caption: string; filename: string; description: string | null },
    now: Date,
  ): Promise<AgentReply | undefined> {
    const search = this.tools.find((tool) => tool.definition.name === 'search_files');
    const update = this.tools.find((tool) => tool.definition.name === 'caption_file');
    if (!search || !update) return undefined;
    const english = request.user.locale === 'en-US';
    const context = { user: request.user, now, messageId: request.messageId };
    const found = decodeResult(await search.run({ query: caption.description || caption.caption }, context));
    const evidence: ToolEvidence[] = [{ name: 'search_files', args: { query: caption.description || caption.caption }, result: found }];
    const candidates = rows(found).filter((row) => row.downloadable === true &&
      row.filename === caption.filename &&
      (!caption.description || row.description === caption.description));
    const unique = found.ok === true && found.hasMore !== true && candidates.length === 1 ? candidates[0] : undefined;
    let reply: string;
    if (unique && typeof unique.id === 'string') {
      const id = unique.id;
      const result = decodeResult(await update.run({ id, caption: caption.caption }, context));
      evidence.push({ name: 'caption_file', args: { id, caption: caption.caption }, result });
      reply = result.ok === true
        // Catalog RSP-HUM-006: a short confirmation, not a second file card.
        ? english ? `Caption “${caption.caption}” saved to ${caption.filename}.`
          : `Keterangan “${caption.caption}” sudah aku simpan di ${caption.filename}.`
        : english ? 'I understood the photo description, but could not save it yet.' : 'Aku paham keterangan fotonya, tapi belum berhasil menyimpannya.';
    } else {
      reply = found.ok !== true
        ? english ? 'I understood the photo description, but file search is unavailable right now.' : 'Aku paham keterangan fotonya, tapi pencarian file sedang bermasalah.'
        : english ? 'I understood the photo description, but could not identify exactly which saved photo to update.' : 'Aku paham keterangan fotonya, tapi belum bisa memastikan foto tersimpan yang mana.';
    }
    const intent: Intent = {
      scope: 'in_scope', confidence: 1,
      actions: [{ entity: 'file', operation: 'update', explicitMutation: true }],
      needsClarification: false, conversation: 'none', effort: 'simple', needsMemory: false,
      hasOutOfScopePart: false, allResults: false, readMode: 'none', requestedLimit: null,
      dueAfter: null, dueBefore: null, timePreset: 'none', mutationDatePreset: 'none',
    };
    return { text: reply, model: 'deterministic', usage: emptyUsage(), toolCalls: evidence.length,
      conversationState: stateFromEvidence(intent, evidence, reply, now) };
  }

  private async renameNamedFile(
    request: AgentRequest,
    rename: { source: string; filename: string },
    now: Date,
  ): Promise<AgentReply | undefined> {
    const search = this.tools.find((tool) => tool.definition.name === 'search_files');
    const update = this.tools.find((tool) => tool.definition.name === 'rename_file');
    if (!search || !update) return undefined;
    const english = request.user.locale === 'en-US';
    const intent: Intent = {
      scope: 'in_scope', confidence: 1,
      actions: [{ entity: 'file', operation: 'update', explicitMutation: true }],
      needsClarification: false, conversation: 'none', effort: 'simple', needsMemory: false,
      hasOutOfScopePart: false, allResults: false, readMode: 'none', requestedLimit: null,
      dueAfter: null, dueBefore: null, timePreset: 'none', mutationDatePreset: 'none',
    };
    const context = { user: request.user, now, messageId: request.messageId };
    const found = decodeResult(await search.run({ query: rename.source }, context));
    const candidates = rows(found).filter((row) => row.downloadable === true);
    const exact = candidates.filter((row) => typeof row.filename === 'string' &&
      matchesRequestedFile(row.filename, rename.source));
    const named = candidates.filter((row) => typeof row.filename === 'string' &&
      row.filename.toLocaleLowerCase().includes(rename.source.toLocaleLowerCase()));
    const matches = exact.length ? exact : named.length ? named : candidates;
    const evidence: ToolEvidence[] = [{ name: 'search_files', args: { query: rename.source }, result: found }];
    let reply: string;
    if (found.ok !== true) {
      reply = english ? 'File search is unavailable right now. Please try again.' : 'Pencarian file sedang bermasalah. Coba lagi sebentar.';
    } else if (matches.length === 0) {
      reply = english ? `I couldn't find a saved file named ${rename.source}.` : `Aku belum menemukan file tersimpan bernama ${rename.source}.`;
    } else if (matches.length > 1 || found.hasMore === true) {
      const names = matches.map((row) => String(row.filename ?? rename.source)).join(', ');
      reply = english ? `I found several files: ${names}. Which one should I rename?` : `Aku menemukan beberapa file: ${names}. Yang mana mau diubah namanya?`;
    } else {
      const id = String(matches[0]!.id ?? '');
      const result = decodeResult(await update.run({ id, filename: rename.filename }, context));
      evidence.push({ name: 'rename_file', args: { id, filename: rename.filename }, result });
      reply = result.ok === true && typeof result.filename === 'string'
        ? english ? responseCard(responseHeading('File renamed', '📎', request.preference?.persona ?? 'ramah'), result.filename,
            [responseField('Previous name', String(result.oldFilename), '📄', request.preference?.persona ?? 'ramah')])
          : responseCard(responseHeading('Nama file diperbarui', '📎', request.preference?.persona ?? 'ramah'), result.filename,
            [responseField('Nama lama', String(result.oldFilename), '📄', request.preference?.persona ?? 'ramah')])
        : english ? 'I found the file, but could not rename it right now.' : 'Filenya ketemu, tapi namanya belum berhasil aku ubah.';
    }
    return { text: reply, model: 'deterministic', usage: emptyUsage(), toolCalls: evidence.length,
      conversationState: stateFromEvidence(intent, evidence, reply, now) };
  }

  private async moveNamedFile(
    request: AgentRequest,
    move: { source: string; folder: string },
    now: Date,
  ): Promise<AgentReply | undefined> {
    const search = this.tools.find((tool) => tool.definition.name === 'search_files');
    const update = this.tools.find((tool) => tool.definition.name === 'move_file');
    if (!search || !update) return undefined;
    const english = request.user.locale === 'en-US';
    const intent: Intent = {
      scope: 'in_scope', confidence: 1,
      actions: [{ entity: 'file', operation: 'update', explicitMutation: true }],
      needsClarification: false, conversation: 'none', effort: 'simple', needsMemory: false,
      hasOutOfScopePart: false, allResults: false, readMode: 'none', requestedLimit: null,
      dueAfter: null, dueBefore: null, timePreset: 'none', mutationDatePreset: 'none',
    };
    const context = { user: request.user, now, messageId: request.messageId };
    const found = decodeResult(await search.run({ query: move.source }, context));
    const candidates = rows(found).filter((row) => row.downloadable === true);
    const exact = candidates.filter((row) => typeof row.filename === 'string' &&
      matchesRequestedFile(row.filename, move.source));
    const named = candidates.filter((row) => typeof row.filename === 'string' &&
      row.filename.toLocaleLowerCase().includes(move.source.toLocaleLowerCase()));
    const matches = exact.length ? exact : named.length ? named : candidates;
    const evidence: ToolEvidence[] = [{ name: 'search_files', args: { query: move.source }, result: found }];
    let reply: string;
    if (found.ok !== true) {
      reply = english ? 'File search is unavailable right now. Please try again.' : 'Pencarian file sedang bermasalah. Coba lagi sebentar.';
    } else if (matches.length === 0) {
      reply = english ? `I couldn't find a saved file named ${move.source}.` : `Aku belum menemukan file tersimpan bernama ${move.source}.`;
    } else if (matches.length > 1 || found.hasMore === true) {
      const names = matches.map((row) => String(row.filename ?? move.source)).join(', ');
      reply = english ? `I found several files: ${names}. Which one should I move?` : `Aku menemukan beberapa file: ${names}. Yang mana mau dipindahkan?`;
    } else {
      const id = String(matches[0]!.id ?? '');
      const result = decodeResult(await update.run({ id, folder: move.folder }, context));
      evidence.push({ name: 'move_file', args: { id, folder: move.folder }, result });
      if (result.ok === true) {
        reply = english
          ? responseCard(responseHeading('File moved', '📁', request.preference?.persona ?? 'ramah'), String(result.filename),
              [responseField('Folder', String(result.folder), '🗂️', request.preference?.persona ?? 'ramah')])
          : responseCard(responseHeading('File dipindahkan', '📁', request.preference?.persona ?? 'ramah'), String(result.filename),
              [responseField('Folder', String(result.folder), '🗂️', request.preference?.persona ?? 'ramah')]);
      } else if (result.code === 'folder_not_found') {
        reply = english
          ? `Folder ${move.folder} doesn't exist yet. Which existing folder should I use?`
          : `Folder ${move.folder} belum ada. Mau dipindahkan ke folder yang mana?`;
      } else if (result.code === 'folder_ambiguous') {
        reply = english
          ? `Several folders are named ${move.folder}. Which one should I use?`
          : `Ada beberapa folder bernama ${move.folder}. Yang mana tujuan pemindahannya?`;
      } else {
        reply = english ? 'I found the file, but could not move it right now.' : 'Filenya ketemu, tapi belum berhasil aku pindahkan.';
      }
    }
    return { text: reply, model: 'deterministic', usage: emptyUsage(), toolCalls: evidence.length,
      conversationState: stateFromEvidence(intent, evidence, reply, now) };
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

function freshConversationState(request: AgentRequest, now: Date): ConversationState | undefined {
  const state = request.conversationState;
  return state?.version === 1 && now.getTime() - new Date(state.at).getTime() < STATE_TTL_MS ? state : undefined;
}

/** Carries a receipt past a turn about something else, unless that turn recorded a transaction. */
function withPendingReceipt(
  reply: AgentReply, pending: PendingReceipt | undefined, usage: ResponseUsage, now: Date,
): AgentReply {
  const total = { ...reply.usage };
  accumulate(total, usage);
  const recorded = reply.conversationState?.successfulMutations?.some((name) =>
    name === 'create_financial_transaction' || name === 'create_financial_transactions');
  if (!pending || recorded) return { ...reply, usage: total };
  const state: ConversationState = reply.conversationState ??
    { version: 1, at: now.toISOString(), actions: [], pendingQuestion: null, results: [] };
  return { ...reply, usage: total, conversationState: { ...state, pendingReceipt: pending } };
}

function clipped(value: string | null | undefined, max: number): string | undefined {
  const text = value?.trim().slice(0, max);
  // Small models sometimes write the word instead of a JSON null.
  return text && text.toLowerCase() !== 'null' ? text : undefined;
}

function receiptOffer(receipt: PendingReceipt, english: boolean): string {
  if (!receipt.amount) return english
    ? 'I can record this receipt. What is the total?'
    : receipt.type === 'income'
      ? 'Ini bisa aku catat sebagai pemasukan. Berapa total yang diterima?'
      : 'Struknya bisa aku catat sebagai pengeluaran. Berapa total yang dibayar?';
  const total = rupiah(receipt.amount);
  return english
    ? `The total is ${total}. Would you like me to record it as ${receipt.type === 'income' ? 'income' : 'an expense'}?`
    : `Totalnya ${total}. Mau aku catat sebagai ${receipt.type === 'income' ? 'pemasukan' : 'pengeluaran'}?`;
}

function receiptQuestion(missing: Exclude<ReceiptDetails['missing'], 'none'>, english: boolean): string {
  switch (missing) {
    case 'amount': return english ? 'What is the total on this receipt?' : 'Berapa total di struk ini?';
    case 'date': return english
      ? 'What is the transaction date? Please include the month and year.'
      : 'Tanggal transaksinya kapan? Tulis tanggal, bulan, dan tahunnya ya.';
    case 'own_transfer': return english
      ? 'Is this a transfer between your own accounts, or a payment to someone else?'
      : 'Ini transfer ke rekeningmu sendiri atau pembayaran ke pihak lain?';
  }
}

function emptyUsage(): ResponseUsage {
  return {
    inputTokens: 0,
    outputTokens: 0,
    cachedTokens: 0,
    reasoningTokens: 0,
  };
}

function isLinkDescription(text: string): boolean {
  return !!text && text.length <= 500 && !text.endsWith('?') &&
    !/^(?:simpan|save|oke|ok|iya|ya)(?: aja| saja| dong)?[.!]?$/iu.test(text) &&
    !/^(?:ingatkan|ingetin|buat|cari|cariin|carikan|hapus|ubah|ganti|rename|kirim|kirimin|kirimkan|minta|ambil|ambilkan|unduh|download|show|find|delete|remind|send|get)\b/iu.test(text);
}

function blockingFailureReason(output: string): string | undefined {
  try {
    const result = JSON.parse(output) as {
      ok?: unknown;
      code?: unknown;
      reason?: unknown;
    };

    return result.ok === false &&
      ['reminder_time_required', 'event_start_required', 'event_conflict_confirmation_required'].includes(String(result.code)) &&
      typeof result.reason === 'string' &&
      result.reason.trim().length > 0
      ? result.reason.trim()
      : undefined;
  } catch {
    return undefined;
  }
}
