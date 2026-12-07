import {
  Check,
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

/** What the account is paying for (F11 §2). */
export const USER_PLANS = ['free', 'small', 'pro', 'max'] as const;
export type UserPlan = (typeof USER_PLANS)[number];

/** The onboarding screens of F01 §4, in order. */
export const ONBOARDING_STEPS = ['survey', 'plan', 'channels'] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

/**
 * 03-model-data.md §users. Identity is `googleSub`, never `email`: a Google
 * account can change its address, its subject id cannot.
 */
@Entity('users')
@Check('users_account_kind_check', "account_kind IN ('personal', 'group')")
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Group workspaces are storage principals and cannot sign in. */
  @Column({ type: 'text', default: 'personal' })
  accountKind: 'personal' | 'group';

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

  /**
   * Where the monthly energy cycle is measured from: the day a paid period
   * started, or the signup date on Free. Energy refills on that day of every
   * month, not on the 1st — the cycle a plan is billed on is the cycle its
   * allowance belongs to (F11 §2).
   */
  @Column({ type: 'timestamptz', default: () => 'now()' })
  energyAnchorAt: Date;

  /**
   * When files above the Free storage allowance get deleted, after a paid plan
   * lapses. Null while everything fits.
   */
  @Column({ type: 'timestamptz', nullable: true })
  storagePurgeAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  storagePurgeWarnedAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  storagePurgeFinalWarningAt: Date | null;

  /**
   * When this user was last told in full that their energy is spent. The
   * first such reply of a local day is the full one; the rest that day are
   * one line (SAT-1, SAT-Q15). Null until it first happens.
   */
  @Column({ type: 'timestamptz', nullable: true })
  energyEmptyToldAt: Date | null;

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

  /**
   * Last inbound message, whatever channel it arrived on, written at most
   * once every five minutes. Denormalised on purpose: "active users today"
   * and "last seen" in the admin list would otherwise be a `MAX(created_at)`
   * subquery over `messages` for every row on the page.
   */
  @Column({ type: 'timestamptz', nullable: true })
  lastSeenAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;

  @DeleteDateColumn({ type: 'timestamptz', nullable: true })
  deletedAt: Date | null;

  @OneToOne('UserPreference', (preference: UserPreference) => preference.user)
  preference?: UserPreference;
}
