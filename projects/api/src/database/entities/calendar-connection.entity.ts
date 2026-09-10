import {
  Column,
  Check,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { User } from './user.entity.js';

export const CALENDAR_CONNECTION_STATUSES = [
  'active',
  'needs_reauth',
  'disconnected',
  'paused',
] as const;
export type CalendarConnectionStatus =
  (typeof CALENDAR_CONNECTION_STATUSES)[number];

/**
 * One Google Calendar grant per satsy account for the first release. Event
 * cursors and webhook fields live here later; keeping the grant separate from
 * login prevents Calendar access from silently becoming a condition of sign-in.
 */
@Entity('calendar_connections')
@Check('ck_calendar_connections_provider', "provider = 'google'")
@Check(
  'ck_calendar_connections_status',
  "status IN ('active', 'needs_reauth', 'disconnected', 'paused')",
)
@Index('uq_calendar_connections_user_provider', ['userId', 'provider'], {
  unique: true,
})
@Index('uq_calendar_connections_watch_channel', ['watchChannelId'], {
  unique: true,
  where: 'watch_channel_id IS NOT NULL',
})
export class CalendarConnection {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'user_id',
    foreignKeyConstraintName: 'fk_calendar_connections_user',
  })
  user?: User;

  @Column({ type: 'text', default: 'google' })
  provider: string;

  @Column({ type: 'text' })
  providerAccountId: string;

  @Column({ type: 'text' })
  providerAccountEmail: string;

  @Column({ type: 'text', default: 'primary' })
  calendarId: string;

  /** AES-256-GCM envelope; never an access token and never returned by the API. */
  @Column({ type: 'text' })
  encryptedRefreshToken: string;

  @Column({ type: 'text', array: true, default: () => "'{}'" })
  grantedScopes: string[];

  @Column({ type: 'text', nullable: true })
  syncToken: string | null;

  @Column({ type: 'uuid', nullable: true })
  watchChannelId: string | null;

  @Column({ type: 'text', nullable: true })
  watchResourceId: string | null;

  /** SHA-256 of the token Google echoes in X-Goog-Channel-Token. */
  @Column({ type: 'text', nullable: true })
  watchTokenHash: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  watchExpiresAt: Date | null;

  @Column({ type: 'text', default: 'active' })
  status: CalendarConnectionStatus;

  @Column({ type: 'timestamptz', nullable: true })
  lastSyncedAt: Date | null;

  @Column({ type: 'text', nullable: true })
  lastErrorCode: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
