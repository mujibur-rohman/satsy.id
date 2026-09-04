import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import type { Channel } from '../../common/types/channel.type.js';
import { User } from './user.entity.js';

/**
 * F01 §6. One-time codes that bind a channel identity to an account:
 * `lnk_XXXX` in a Telegram deep link (30 minutes), `SATSY-XXXX` typed into
 * WhatsApp by hand (15 minutes).
 *
 * The code itself is the primary key — it is what arrives from the channel,
 * and a surrogate id would only add a lookup.
 */
@Entity('channel_link_codes')
@Index('idx_channel_link_codes_open', ['userId', 'expiresAt'], {
  where: 'used_at IS NULL',
})
export class ChannelLinkCode {
  @PrimaryColumn({ type: 'text' })
  code: string;

  @Column('uuid')
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'user_id',
    foreignKeyConstraintName: 'fk_channel_link_codes_user',
  })
  user?: User;

  @Column({ type: 'text' })
  targetChannel: Channel;

  @Column({ type: 'timestamptz' })
  expiresAt: Date;

  /** Set on redemption. Single use: a non-null value means the code is spent. */
  @Column({ type: 'timestamptz', nullable: true })
  usedAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
