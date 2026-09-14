import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  OneToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { Channel } from '../../common/types/channel.type.js';
import type { UserPreference } from './user-preference.entity.js';

/**
 * What the account is paying for. `trial` is a state, not a tier — it carries
 * the Pro feature set and resolves to it in `planTier` (F11 §2).
 */
export const USER_PLANS = ['free', 'trial', 'pro', 'max'] as const;
export type UserPlan = (typeof USER_PLANS)[number];

/** The onboarding screens of F01 §4, in order. */
export const ONBOARDING_STEPS = ['survey', 'plan', 'channels'] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

/**
 * 03-model-data.md §users. Identity is `googleSub`, never `email`: a Google
 * account can change its address, its subject id cannot.
 */
@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'text', unique: true })
  googleSub: string;

  /** From Google, already verified. Used for the WhatsApp outage path (F01 §4.8). */
  @Column({ type: 'text' })
  email: string;

  @Column({ type: 'text', nullable: true })
  displayName: string | null;

  /** IANA name, e.g. `Asia/Jakarta`. Never an abbreviation — WIB/WITA/WIT do not survive DST rule changes. */
  @Column({ type: 'text', default: 'Asia/Jakarta' })
  timezone: string;

  @Column({ type: 'text', default: 'id-ID' })
  locale: string;

  @Column({ type: 'text', default: 'free' })
  plan: UserPlan;

  @Column({ type: 'timestamptz', nullable: true })
  planExpiresAt: Date | null;

  /** Cancelled with no refund: the plan ends at `planExpiresAt`, with no grace. */
  @Column({ type: 'timestamptz', nullable: true })
  planCanceledAt: Date | null;

  /** Free-plan file retention deadline. Null while storage is retained. */
  @Column({ type: 'timestamptz', nullable: true })
  storagePurgeAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  storagePurgeWarnedAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  storagePurgeFinalWarningAt: Date | null;

  /** Null means the 7-day trial was never used by this live account. */
  @Column({ type: 'timestamptz', nullable: true })
  trialUsedAt: Date | null;

  @Column({ type: 'text', default: 'telegram' })
  primaryChannel: Channel;

  /**
   * Last onboarding screen the user finished (F01 §7). Null before the first
   * one; irrelevant once `onboardedAt` is set.
   */
  @Column({ type: 'text', nullable: true })
  onboardingStep: OnboardingStep | null;

  @Column({ type: 'timestamptz', nullable: true })
  onboardedAt: Date | null;

  /**
   * Set when reminders were paused for going quiet (F12 §6); cleared by the
   * gateway on the next inbound message, whichever channel it arrives on.
   */
  @Column({ type: 'timestamptz', nullable: true })
  remindersPausedAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;

  @DeleteDateColumn({ type: 'timestamptz', nullable: true })
  deletedAt: Date | null;

  @OneToOne('UserPreference', (preference: UserPreference) => preference.user)
  preference?: UserPreference;
}
