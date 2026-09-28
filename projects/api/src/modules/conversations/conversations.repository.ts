import { Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { InjectRepository } from '@nestjs/typeorm';
import {
  IsNull,
  LessThan,
  MoreThan,
  MoreThanOrEqual,
  Repository,
} from 'typeorm';
import { AgentTurn, Message } from '../../database/entities/index.js';
import { ScopedRepository } from '../../database/scoped.repository.js';
import type { InboundMessage } from '../gateway/channel-adapter.js';
import { MessagesRepository } from '../messages/messages.repository.js';
import type { ConversationState } from '../agent/semantic-router.js';

export const HISTORY_TURNS = 20;
export const HISTORY_CHARACTERS = 12_000;
export type HistoryMessage = { role: 'user' | 'assistant'; content: string };

/** Stable within a group without exposing a phone number or Telegram id to the model. */
export function groupSpeaker(senderId: string): string {
  return `Member ${createHash('sha256').update(senderId).digest('hex').slice(0, 8)}`;
}

@Injectable()
export class ConversationsRepository extends ScopedRepository<AgentTurn> {
  constructor(@InjectRepository(AgentTurn) repository: Repository<AgentTurn>) {
    super(repository);
  }

  async accept(userId: string, inbound: InboundMessage): Promise<AgentTurn> {
    return this.repository.manager.transaction(async (manager) => {
      // Acceptance has its own short lock; it never waits for an LLM call.
      // It also ensures sequence order matches committed acceptance order.
      await manager.query(
        `SELECT pg_advisory_xact_lock(hashtextextended($1, 0))`,
        [`ingest:${userId}`],
      );
      const turns = new ConversationsRepository(
        manager.getRepository(AgentTurn),
      );
      const identity = {
        channel: inbound.channel,
        channelUserId: inbound.channelUserId,
        channelMessageId: inbound.channelMessageId,
      };
      const existing = await turns.findOne(userId, identity);
      if (existing) return existing;

      const messages = new MessagesRepository(manager.getRepository(Message));
      const message = await messages.create(userId, {
        channel: inbound.channel,
        channelMessageId: inbound.channelMessageId,
        direction: 'inbound',
        role: 'user',
        content: inbound.text ?? null,
        mediaRefs: inbound.media ?? null,
      });
      return turns.create(userId, {
        ...identity,
        inboundMessageId: message.id,
      });
    });
  }

  async firstPending(userId: string): Promise<AgentTurn | null> {
    const [turn] = await this.find(userId, {
      where: { completedAt: IsNull() },
      order: { sequence: 'ASC' },
      take: 1,
    });
    return turn ?? null;
  }

  /**
   * The turn and everything unanswered behind it, with the messages attached.
   *
   * What the caller does with them is F02 §11's batching rule: messages that
   * arrive within seconds of each other are one thought, and answering each
   * separately turns "besok" / "jam 10" / "meeting sama Budi" into three
   * useless items.
   */
  pendingFrom(turn: AgentTurn, limit: number): Promise<AgentTurn[]> {
    return this.find(turn.userId, {
      where: {
        completedAt: IsNull(),
        sequence: MoreThanOrEqual(turn.sequence),
      },
      order: { sequence: 'ASC' },
      take: limit,
      relations: { inboundMessage: true },
    });
  }

  /** Cross-account IDs only, for repairing the database-to-Redis handoff. */
  pendingPage(afterSequence = '0'): Promise<AgentTurn[]> {
    return this.repository.find({
      where: { completedAt: IsNull(), sequence: MoreThan(afterSequence) },
      order: { sequence: 'ASC' },
      take: 100,
      select: { id: true, userId: true, sequence: true, completedAt: true },
    });
  }

  async history(turn: AgentTurn, groupId?: string): Promise<HistoryMessage[]> {
    const previous = await this.find(turn.userId, {
      where: { sequence: LessThan(turn.sequence) },
      order: { sequence: 'DESC' },
      take: HISTORY_TURNS,
      relations: { inboundMessage: true },
    });
    const senders = groupId && previous.length
      ? await this.repository.manager.query<{
          channel_message_id: string;
          sender_channel_id: string;
        }[]>(
          `SELECT channel_message_id, sender_channel_id FROM group_turns
           WHERE group_id = $1 AND channel_message_id = ANY($2)`,
          [groupId, previous.map((entry) => entry.channelMessageId)],
        )
      : [];
    const byMessage = new Map(senders.map((row) => [row.channel_message_id,
      groupSpeaker(row.sender_channel_id)]));
    // A turn with no reply of its own is one that was merged into the next
    // one's answer (F02 §11). Its words still belong in the history — dropping
    // them is how "jam 10" disappears and the follow-up stops making sense.
    const groups: HistoryMessage[][] = previous
      .filter((entry) => entry.completedAt)
      .reverse()
      .map((entry) => [
        ...(entry.inboundMessage?.content
          ? [{ role: 'user' as const, content: groupId
              ? `[${byMessage.get(entry.channelMessageId) ?? 'Group member'}] ${entry.inboundMessage.content}`
              : entry.inboundMessage.content }]
          : []),
        ...(entry.reply
          ? [{ role: 'assistant' as const, content: entry.reply.text }]
          : []),
      ])
      .filter((group) => group.length > 0);

    // Retain pre-migration conversations without letting queued future input
    // enter the context. New conversations are paired by accepted sequence,
    // since an earlier reply can be written after a later message arrives.
    if (previous.length < HISTORY_TURNS) {
      const [first] = await this.find(turn.userId, {
        order: { sequence: 'ASC' },
        take: 1,
      });
      if (first) {
        const legacy = await new MessagesRepository(
          this.repository.manager.getRepository(Message),
        ).historyBefore(turn.userId, first.createdAt);
        groups.unshift(...legacy.map((message) => [message]));
      }
    }
    const selected: HistoryMessage[][] = [];
    let characters = 0;
    let count = 0;
    for (const group of groups.reverse()) {
      const size = group.reduce(
        (sum, message) => sum + message.content.length,
        0,
      );
      if (
        characters + size > HISTORY_CHARACTERS ||
        count + group.length > HISTORY_TURNS * 2
      )
        break;
      selected.unshift(group);
      characters += size;
      count += group.length;
    }
    return selected.flat();
  }

  async conversationState(turn: AgentTurn): Promise<ConversationState | undefined> {
    const [previous] = await this.find(turn.userId, {
      where: { sequence: LessThan(turn.sequence), channel: turn.channel,
        channelUserId: turn.channelUserId, completedAt: MoreThan(new Date(turn.createdAt.getTime() - 30 * 60_000)) },
      order: { sequence: 'DESC' }, take: 1,
    });
    return previous?.reply?.conversationState;
  }
}
