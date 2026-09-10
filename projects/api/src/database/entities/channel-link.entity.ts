import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import type { Channel } from '../../common/types/channel.type.js';
import { User } from './user.entity.js';

/**
 * 03-model-data.md §channel_links. Maps a channel identity to an account.
 *
 * `uq_channel_links_identity` is what stops two accounts from claiming the same
 * Telegram chat or WhatsApp JID — the most common linking bug.
 */
@Entity('channel_links')
@Unique('uq_channel_links_identity', ['channel', 'channelUserId'])
@Index('idx_channel_links_user', ['userId'], { where: 'is_active' })
export class ChannelLink {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'user_id',
    foreignKeyConstraintName: 'fk_channel_links_user',
  })
  user?: User;

  @Column({ type: 'text' })
  channel: Channel;

  /** Telegram chat id, or WhatsApp JID. */
  @Column({ type: 'text' })
  channelUserId: string;

  /** Public Telegram username when the account has one. Never used for delivery. */
  @Column({ type: 'text', nullable: true })
  channelUsername: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  verifiedAt: Date | null;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
