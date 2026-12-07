import { AttachmentsService } from '../attachments/attachments.service.js';
import { energyCopy, refillDate } from '../energy/energy.copy.js';
import { EnergyService } from '../energy/energy.service.js';
import { HttpException, Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ChannelsConfig } from '../../config/configuration.js';
import { DataSource } from 'typeorm';
import type { AgentTurn, Message } from '../../database/entities/index.js';
import { User } from '../../database/entities/index.js';
import { inTransaction } from '../../database/transaction-context.js';
import { AgentService, type AgentReply } from '../agent/agent.service.js';
import { ChannelLinkingService } from '../channels/channel-linking.service.js';
import { ChannelRegistry } from '../gateway/channel-registry.js';
import { IngestService } from '../ingest/ingest.service.js';
import { gatewayCopy } from '../gateway/gateway.copy.js';
import { ItemsService } from '../items/items.service.js';
import { MessagesRepository } from '../messages/messages.repository.js';
import { UserPreferencesRepository } from '../users/user-preferences.repository.js';
import { UsersRepository } from '../users/users.repository.js';
import { toShortClock } from '../agent/local-time.js';
import { planTier } from '../users/plan.js';
import { energyCycle } from '../energy/energy.service.js';
import { ConversationsRepository, groupSpeaker } from './conversations.repository.js';
import { GROUP_TURNS_PER_CYCLE, MEMBER_TURNS_PER_DAY } from '../groups/groups.service.js';
import type { ConversationJob } from './conversation-queue.service.js';
import { whileTyping } from './typing-keepalive.js';

const MAX_AGENT_FAILURES = 3;

/**
 * 02-arsitektur-teknis.md §5: past three seconds, say something without
 * saying anything. Telegram clears the indicator after five, so it is repeated
 * a little sooner than that for as long as the wait lasts.
 */
const TYPING_AFTER_MS = 3000;
const TYPING_EVERY_MS = 4000;

/** Bounded, because a turn that never completes would otherwise keep its entry. */
const TYPING_TRACKED = 500;

/**
 * F02 §11: messages that arrive one after another are one thought.
 *
 * Two numbers, and the trade-off between them is the whole design. satsy waits
 * for `BATCH_QUIET_MS` of silence before answering, which is what lets
 * "besok" / "jam 10" / "meeting sama Budi" become one meeting instead of three
 * pieces of rubbish — and it is also a delay paid by every single message,
 * against the p50 of three seconds F02 §12 asks for. It is set low on purpose;
 * people who send fragments send them fast.
 *
 * `BATCH_MAX_MS` is the ceiling: someone typing without pause still gets an
 * answer, and it is the ten seconds the spec names.
 */
const BATCH_QUIET_MS = 1200;
const BATCH_MAX_MS = 10_000;

/**
 * Above this many characters a message is treated as a finished thought and
 * answered straight away — no waiting, though anything that already arrived is
 * still merged into it.
 *
 * The number comes from what a burst actually looks like. It opens with
 * something tiny — "besok", "jam 10" — and grows; "ingetin besok jam 9 bayar
 * listrik" is thirty-three characters and needs no continuation. Only the
 * first message is measured, because only the first one has to decide whether
 * to wait, and making the common complete instruction wait would spend the
 * three-second budget of F02 §12 on the case that never needed it.
 */
const BATCH_FRAGMENT_CHARACTERS = 24;

/** Nobody sends more than this in one breath, and the merged prompt has to stay readable. */
const BATCH_LIMIT = 8;

export const BATCHING = {
  quietMs: BATCH_QUIET_MS,
  maxMs: BATCH_MAX_MS,
  fragmentCharacters: BATCH_FRAGMENT_CHARACTERS,
} as const;

/** A button press. Never merged with anything: it is an instruction, not a sentence. */
const ACTION_PATTERN = /^(done|snooze1h|snooze1d):([0-9a-f-]{36})$/;

@Injectable()
export class ConversationWorker {
  private readonly logger = new Logger(ConversationWorker.name);
  private readonly lastTyping = new Map<string, number>();
  constructor(
    private readonly source: DataSource,
    private readonly energy: EnergyService,
    private readonly turns: ConversationsRepository,
    private readonly messages: MessagesRepository,
    private readonly agent: AgentService,
    private readonly users: UsersRepository,
    private readonly preferences: UserPreferencesRepository,
    private readonly linking: ChannelLinkingService,
    private readonly ingest: IngestService,
    private readonly channels: ChannelRegistry,
    private readonly items: ItemsService,
    private readonly attachments: AttachmentsService,
    @Optional() private readonly config?: ConfigService,
  ) {}

  async run(data: ConversationJob): Promise<'done' | 'waiting'> {
    // A session advisory lock covers both preparation and delivery, even across
    // multiple worker processes. Different users can progress concurrently.
    const runner = this.source.createQueryRunner();
    await runner.connect();
    let locked = false;
    const key = `conversation:${data.userId}`;
    try {
      const [result] = await runner.query(
        'SELECT pg_try_advisory_lock(hashtextextended($1, 0)) AS locked',
        [key],
      );
      locked = result.locked;
      if (!locked) return 'waiting';

      let turn = await this.turns.findOne(data.userId, { id: data.turnId });
      if (!turn || turn.completedAt) return 'done';
      if ((await this.turns.firstPending(data.userId))?.id !== turn.id)
        return 'waiting';

      const user = await this.users.findById(turn.userId);
      const [group] = await this.source.query<{
        id: string;
        channel: string;
        status: string;
        owner_user_id: string;
      }[]>(
        `SELECT id, channel, status, owner_user_id FROM groups
         WHERE workspace_user_id = $1`,
        [turn.userId],
      );
      const owner = group
        ? await this.source.getRepository(User).findOneBy({ id: group.owner_user_id })
        : null;
      const channels = this.config?.get<ChannelsConfig>('channels');
      const groupEnabled = !group || (group.channel === 'telegram'
        ? channels?.telegramGroupPrivacyConfirmed === true
        : channels?.whatsappGroupsEnabled === true);
      const link = await this.linking.identify(
        turn.channel,
        turn.channelUserId,
      );
      if (
        !user ||
        (group && (!groupEnabled || group.status !== 'active' || !owner || planTier(owner) !== 'max')) ||
        user.primaryChannel !== turn.channel ||
        !link?.isActive ||
        link.userId !== turn.userId
      ) {
        await this.turns.update(
          turn.userId,
          { id: turn.id },
          { completedAt: new Date() },
        );
        return 'done';
      }

      if (!turn.reply) {
        // Before anything else: a voice note is not a question until it is
        // text. Reading it belongs to the ingest worker, so this only asks
        // whether that has happened, and waits without burning a retry if it
        // has not (F02 §4).
        const inbound = await this.messages.findOneOrFail(turn.userId, {
          id: turn.inboundMessageId,
        });
        const copy = gatewayCopy(user.locale);
        const energyMessages = energyCopy(user.locale);
        const media = await this.ingest.prepare(
          inbound,
          turn.createdAt,
          undefined,
          user.locale,
        );

        if (media.state === 'waiting') {
          await this.hint(turn);

          return 'waiting';
        }

        const mediaFailure = media.state === 'failed' ? media.reply : null;

        // Then: is the user still talking? A burst of short messages is one
        // thought, and answering the first of them alone is how three items
        // get created out of one (F02 §11).
        // Different group members can send fragments at the same instant.
        // Until sender-aware batching is stored on turns, keep each group turn separate.
        const batch = group ? [] : await this.batchFrom(turn, inbound);

        if (batch === 'waiting') {
          await this.hint(turn);

          return 'waiting';
        }

        // The reply belongs to the last thing the user said, and the messages
        // before it are closed without one. That order is what keeps the
        // history readable afterwards: three fragments, then one answer.
        const leader = turn;
        const answered = batch.at(-1) ?? leader;
        const silent = [leader, ...batch].filter(
          (entry) => entry.id !== answered.id,
        );
        const text = [
          inbound.content,
          ...batch.map((entry) => entry.inboundMessage!.content),
        ]
          .filter(Boolean)
          .join('\n');

        try {
          await inTransaction(this.source, async (manager) => {
            const current = await this.turns.findOneOrFail(
              leader.userId,
              { id: answered.id },
              {
                lock: { mode: 'pessimistic_write' },
              },
            );
            if (current.reply || current.completedAt) return;
            const action = ACTION_PATTERN.exec(inbound.content?.trim() ?? '');
            // One energy for whatever the model is asked, however it arrived:
            // a voice note heard and answered is one, not two. A file that
            // could not be read costs nothing — the model is never asked
            // anything — and neither does a button, nor the rest of a burst.
            const groupSender = group
              ? await manager.query<{ sender_channel_id: string }[]>(
                  `SELECT sender_channel_id FROM group_turns
                   WHERE group_id = $1 AND channel_message_id = $2`,
                  [group.id, current.channelMessageId],
                )
              : [];
            if (group && owner) {
              await manager.query(`SELECT id FROM users WHERE id = $1 FOR UPDATE`, [owner.id]);
            }
            const groupPeriod = group && owner ? energyCycle(owner).period : null;
            const groupDay = group && owner
              ? new Intl.DateTimeFormat('en-CA', { timeZone: owner.timezone,
                  year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
              : null;
            const groupUsage = group && owner && groupSender[0]
              ? await manager.query<{ spent: number }[]>(
                  `SELECT spent FROM group_usage WHERE owner_user_id = $1 AND period = $2`,
                  [owner.id, groupPeriod],
                )
              : [];
            const memberUsage = group && groupSender[0]
              ? await manager.query<{ spent: number }[]>(
                  `SELECT spent FROM group_member_usage
                   WHERE group_id = $1 AND sender_channel_id = $2 AND day = $3`,
                  [group.id, groupSender[0].sender_channel_id, groupDay],
                )
              : [];
            const groupAllowed = !group || (
              !!owner && !!groupSender[0] &&
              (groupUsage[0]?.spent ?? 0) < GROUP_TURNS_PER_CYCLE &&
              (memberUsage[0]?.spent ?? 0) < MEMBER_TURNS_PER_DAY
            );
            const energy =
              groupAllowed && !action && !mediaFailure && text
                ? await this.energy.spend(owner ?? user)
                : null;
            // Out of energy is said in full once a day; the rest of that day
            // gets one line (SAT-1, SAT-Q15). Text, voice notes and files
            // share the same day. Groups keep their own limit reply.
            const outOfEnergy =
              !group &&
              !action &&
              ((media.state === 'failed' && media.outOfEnergy === true) ||
                energy?.allowed === false);
            let stillEmpty: string | null = null;
            if (outOfEnergy && !(await this.energy.claimEmptyNotice(user))) {
              const summary = await this.energy.summary(user);
              stillEmpty = energyMessages.stillEmpty(
                summary.tier,
                refillDate(summary.refillsOn, user.locale),
              );
            }
            const reply = action
              ? plainReply(await this.runAction(current, action[1], action[2]))
              : stillEmpty
                ? plainReply(stillEmpty)
              : mediaFailure
                ? plainReply(mediaFailure)
                : !groupAllowed
                  ? plainReply('Jatah penggunaan grup saat ini habis. Coba lagi setelah jatahnya terisi.')
                : !text
                  ? plainReply(copy.textOnly)
                  : energy && !energy.allowed
                    ? // Out of energy stops every plan alike. The message
                      // itself is still stored (F11 §5); only the answer waits.
                      plainReply(
                        energyMessages.empty(
                          energy.tier,
                          refillDate(energy.refillsOn, user.locale),
                        ),
                      )
                    : // The model is the long wait of a text turn: keep
                      // "typing" on for all of it, not only for files.
                      await whileTyping(() => this.showTyping(leader), async () => this.agent.respond({
                        // Free traffic stays on economy routing (05 §6): a
                        // unit of energy costs the same to spend on any plan,
                        // not the same to serve.
                        cheapModel: energy?.tier === 'free',
                        user,
                        ...(group ? { group: {
                          id: group.id,
                          channel: group.channel,
                          speaker: groupSpeaker(groupSender[0]?.sender_channel_id ?? ''),
                        } } : {}),
                        preference: await this.preferences.find(leader.userId),
                        text,
                        messageId: inbound.id,
                        fileDelivery:
                          leader.channel === 'telegram' ||
                          leader.channel === 'whatsapp',
                        // The history of where the burst started, so its own
                        // messages are not in it twice.
                        history: await this.turns.history(leader, group?.id),
                        conversationState:
                          await this.turns.conversationState(leader),
                        // Relative dates stay anchored to acceptance, even on retry.
                        now: leader.createdAt,
                      }), TYPING_EVERY_MS);
            if (group && owner && groupSender[0] && energy?.allowed) {
              await manager.query(
                `INSERT INTO group_usage(owner_user_id, period, spent) VALUES ($1, $2, 1)
                 ON CONFLICT(owner_user_id, period)
                 DO UPDATE SET spent = group_usage.spent + 1`,
                [owner.id, groupPeriod],
              );
              await manager.query(
                `INSERT INTO group_member_usage(group_id, sender_channel_id, day, spent)
                 VALUES ($1, $2, $3, 1)
                 ON CONFLICT(group_id, sender_channel_id, day)
                 DO UPDATE SET spent = group_member_usage.spent + 1`,
                [group.id, groupSender[0].sender_channel_id, groupDay],
              );
              await manager.query(
                `UPDATE group_turns SET reply = $1, completed_at = now()
                 WHERE group_id = $2 AND channel_message_id = $3`,
                [reply.text, group.id, current.channelMessageId],
              );
            }
            if (energy?.allowed && energy.notice) {
              const refill = refillDate(energy.refillsOn, user.locale);
              reply.text += `\n\n${
                energy.notice === 'last'
                  ? energyMessages.last(energy.tier, refill)
                  : energyMessages.low(energy.remaining, refill)
              }`;
            }
            await this.turns.update(
              current.userId,
              { id: current.id },
              { reply },
            );

            for (const entry of silent) {
              await this.turns.update(
                current.userId,
                { id: entry.id },
                { completedAt: new Date() },
              );
            }
          });
        } catch (error) {
          this.logger.error(`Agent turn ${leader.id} failed`, error);
          const failures = leader.failures + 1;
          await this.turns.update(
            leader.userId,
            { id: leader.id },
            { failures },
          );

          if (failures < MAX_AGENT_FAILURES) throw error;

          // Out of attempts. The apology goes on the turn delivery is about to
          // look at, and the rest of the burst is closed with it — otherwise
          // the recovery sweep would pick a leftover fragment up and ask the
          // model to answer half a sentence.
          await this.turns.update(
            leader.userId,
            { id: answered.id },
            { reply: plainReply(copy.agentUnavailable) },
          );

          for (const entry of silent) {
            await this.turns.update(
              entry.userId,
              { id: entry.id },
              { completedAt: new Date() },
            );
          }
        }
        // Delivery continues on whichever turn ended up holding the reply.
        turn = await this.turns.findOneOrFail(data.userId, { id: answered.id });
      }
      if (turn.completedAt || !turn.reply) return 'done';

      // Re-check after a potentially slow model call. Never send queued private
      // content to a chat that was unlinked/reassigned while it was running.
      const destination = await this.linking.identify(
        turn.channel,
        turn.channelUserId,
      );
      const currentGroup = group
        ? await this.source.query<{ status: string; owner_user_id: string }[]>(
            `SELECT status, owner_user_id FROM groups WHERE id = $1`,
            [group.id],
          )
        : [];
      const currentOwner = currentGroup[0]?.owner_user_id
        ? await this.source.getRepository(User).findOneBy({
            id: currentGroup[0].owner_user_id,
          })
        : null;
      if (
        (group && (!groupEnabled || currentGroup[0]?.status !== 'active' ||
          !currentOwner || planTier(currentOwner) !== 'max')) ||
        !destination?.isActive ||
        destination.userId !== turn.userId ||
        (await this.users.findById(turn.userId))?.primaryChannel !==
          turn.channel
      ) {
        await this.turns.update(
          turn.userId,
          { id: turn.id },
          { completedAt: new Date() },
        );
        return 'done';
      }
      // A deliberately silent reply ("ok" after a card) sends nothing.
      if (!turn.reply.text.trim() && !turn.reply.attachmentIds?.length) {
        await this.turns.update(
          turn.userId,
          { id: turn.id },
          { completedAt: new Date() },
        );
        return 'done';
      }
      const adapter = this.channels.get(turn.channel);
      if (!adapter)
        throw new Error(`No adapter registered for ${turn.channel}`);
      for (const id of turn.reply.attachmentIds ?? []) {
        // Resolve bytes at delivery time: retries do not depend on expiring URLs,
        // and deletion and ownership are checked again before sending.
        const media = await this.attachments.fileMedia(turn.userId, id);
        await adapter.send(turn.channelUserId, {
          text: '',
          media,
          idempotencyKey: `turn:${turn.id}:file:${id}`,
        });
      }
      const sent = await adapter.send(turn.channelUserId, {
        text: turn.reply.text,
        idempotencyKey: `turn:${turn.id}`,
      });
      const ready = turn;
      await inTransaction(this.source, async () => {
        const current = await this.turns.findOneOrFail(
          ready.userId,
          { id: ready.id },
          {
            lock: { mode: 'pessimistic_write' },
          },
        );
        if (current.completedAt) return;
        const reply = ready.reply!;
        await this.messages.create(ready.userId, {
          channel: ready.channel,
          channelMessageId: sent.channelMessageId || null,
          direction: 'outbound',
          role: 'assistant',
          content: reply.text,
          model: reply.model || null,
          tokensIn: reply.usage.inputTokens,
          tokensOut: reply.usage.outputTokens,
          cacheReadTokens: reply.usage.cachedTokens,
        });
        await this.turns.update(
          ready.userId,
          { id: ready.id },
          { completedAt: new Date() },
        );
      });
      this.lastTyping.delete(turn.id);
      return 'done';
    } finally {
      try {
        if (locked)
          await runner.query(
            'SELECT pg_advisory_unlock(hashtextextended($1, 0))',
            [key],
          );
      } finally {
        await runner.release();
      }
    }
  }

  /**
   * The turns that belong with this one, or `'waiting'` while the user might
   * still be adding to them.
   *
   * Three things are never merged, and each for its own reason: a button press
   * is an instruction rather than a sentence; a message carrying a file has
   * already been through ingestion and its timing says nothing about typing;
   * and a gap longer than the window is a new thought, not a continuation.
   */
  private async batchFrom(
    turn: AgentTurn,
    inbound: Message,
  ): Promise<AgentTurn[] | 'waiting'> {
    if (
      ACTION_PATTERN.test(inbound.content?.trim() ?? '') ||
      IngestService.needsIngest(inbound)
    ) {
      return [];
    }

    const pending = await this.turns.pendingFrom(turn, BATCH_LIMIT);
    const batch: AgentTurn[] = [];

    for (const entry of pending.slice(1)) {
      const previous = batch.at(-1) ?? turn;
      const message = entry.inboundMessage;

      if (
        !message?.content ||
        ACTION_PATTERN.test(message.content.trim()) ||
        IngestService.needsIngest(message) ||
        entry.createdAt.getTime() - previous.createdAt.getTime() > BATCH_MAX_MS
      ) {
        break;
      }

      batch.push(entry);
    }

    const newest = batch.at(-1) ?? turn;
    const now = Date.now();
    const quiet = now - newest.createdAt.getTime() >= BATCH_QUIET_MS;
    const patience = now - turn.createdAt.getTime() >= BATCH_MAX_MS;
    const fragment =
      (inbound.content?.trim().length ?? 0) <= BATCH_FRAGMENT_CHARACTERS;

    return quiet || patience || !fragment ? batch : 'waiting';
  }

  /**
   * The "typing" indicator while the turn waits for a file to be read or for
   * a burst of messages to end. The model call has its own (`whileTyping`).
   *
   * Best effort in every sense: it is not sent for a wait short enough that
   * nobody noticed, it is not repeated more often than the channel needs, and
   * a channel that refuses it is not an error — the reply is still coming.
   */
  private async hint(turn: AgentTurn): Promise<void> {
    const now = Date.now();

    if (now - turn.createdAt.getTime() < TYPING_AFTER_MS) return;
    if (now - (this.lastTyping.get(turn.id) ?? 0) < TYPING_EVERY_MS) return;
    if (this.lastTyping.size > TYPING_TRACKED) this.lastTyping.clear();

    this.lastTyping.set(turn.id, now);

    try {
      if (
        (await this.users.findById(turn.userId))?.primaryChannel !==
        turn.channel
      )
        return;
      await this.showTyping(turn);
    } catch (error) {
      this.logger.debug(`Could not show typing: ${String(error)}`);
    }
  }

  /** Sends one "typing" signal to the chat of this turn. */
  private async showTyping(turn: AgentTurn): Promise<void> {
    try {
      await this.channels.get(turn.channel)?.typing(turn.channelUserId);
    } catch (error) {
      this.logger.debug(`Could not show typing: ${String(error)}`);
    }
  }

  private async runAction(
    turn: AgentTurn,
    verb: string,
    itemId: string,
  ): Promise<string> {
    const persona =
      (await this.preferences.find(turn.userId))?.persona ?? 'ramah';
    const user = await this.users.findById(turn.userId);
    const copy = gatewayCopy(user?.locale);
    if (!user) return copy.actionGone(persona);
    try {
      if (verb === 'done') {
        await this.items.complete(user, itemId);
        return copy.actionDone(persona);
      }
      const hours = verb === 'snooze1h' ? 1 : 24;
      const until = new Date(turn.createdAt.getTime() + hours * 3_600_000);
      await this.items.snooze(user, itemId, {
        until: until.toISOString(),
      });

      // The new time, not "satu jam lagi": the answer is read later than it is
      // sent, and by then a relative phrase no longer points anywhere.
      const timezone = user.timezone;
      const clock = toShortClock(until, timezone, user.locale);

      return copy.actionSnoozed(
        hours === 1
          ? clock
          : `${user.locale === 'en-US' ? 'tomorrow' : 'besok'} ${clock}`,
        persona,
      );
    } catch (error) {
      if (error instanceof HttpException && error.getStatus() === 404)
        return copy.actionGone(persona);
      throw error;
    }
  }
}

function plainReply(text: string): AgentReply {
  return {
    text,
    model: '',
    toolCalls: 0,
    usage: {
      inputTokens: 0,
      outputTokens: 0,
      cachedTokens: 0,
      reasoningTokens: 0,
    },
  };
}
