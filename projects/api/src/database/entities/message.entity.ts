import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import type { Channel } from '../../common/types/channel.type.js';
import { User } from './user.entity.js';

export const MESSAGE_DIRECTIONS = ['inbound', 'outbound'] as const;
export type MessageDirection = (typeof MESSAGE_DIRECTIONS)[number];

export const MESSAGE_ROLES = ['user', 'assistant', 'system'] as const;
export type MessageRole = (typeof MESSAGE_ROLES)[number];

/**
 * Why satsy started a conversation. `due` is the only reason left now that the
 * proactive assistant is gone, and the column stays because "did we already
 * message them about this?" is still a question the delivery side asks.
 */
export const PROACTIVE_KINDS = ['due'] as const;
export type ProactiveKind = (typeof PROACTIVE_KINDS)[number];

/**
 * 03-model-data.md §messages. Conversation history, kept both as agent context
 * and as the answer to "where did this come from?".
 *
 * The token and cost columns live here rather than in a separate telemetry
 * table because cost per user is a daily business metric, not analytics that
 * may lag (02-arsitektur-teknis.md §7).
 */
@Entity('messages')
@Index('idx_messages_user_time', ['userId', 'createdAt'])
@Index('idx_messages_proactive', ['proactiveKind', 'createdAt'], {
  where: 'proactive_kind IS NOT NULL',
})
export class Message {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id', foreignKeyConstraintName: 'fk_messages_user' })
  user?: User;

  @Column({ type: 'text' })
  channel: Channel;

  @Column({ type: 'text', nullable: true })
  channelMessageId: string | null;

  @Column({ type: 'text' })
  direction: MessageDirection;

  @Column({ type: 'text' })
  role: MessageRole;

  @Column({ type: 'text', nullable: true })
  content: string | null;

  @Column({ type: 'jsonb', nullable: true })
  mediaRefs: unknown | null;

  /** Only set on messages satsy sent on its own initiative. */
  @Column({ type: 'text', nullable: true })
  proactiveKind: ProactiveKind | null;

  @Column({ type: 'uuid', nullable: true })
  proactiveBatchId: string | null;

  @Column({ type: 'integer', nullable: true })
  tokensIn: number | null;

  @Column({ type: 'integer', nullable: true })
  tokensOut: number | null;

  /**
   * Zero on a repeated request means prompt caching broke. Nothing else
   * signals it — the request still succeeds, only the bill goes up.
   */
  @Column({ type: 'integer', nullable: true })
  cacheReadTokens: number | null;

  @Column({ type: 'text', nullable: true })
  model: string | null;

  /** Millionths of a USD. `bigint` comes back as a string from the driver. */
  @Column({ type: 'bigint', nullable: true })
  costMicroUsd: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
