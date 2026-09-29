import type { User } from '../../database/entities/index.js';

export const GRACE_PERIOD_DAYS = 3;

/** There is no trial: every account starts on Free. */
export const PLAN_TIERS = ['free', 'small', 'pro', 'max'] as const;
export type PlanTier = (typeof PLAN_TIERS)[number];

/**
 * Everything a plan allows, in one table.
 *
 * There is exactly one metered limit, and it is energy: every piece of AI work
 * a person asks for costs one, whatever shape it arrived in. Reminders, tasks,
 * events and notes are not capped on any plan — what costs money is
 * the model reading and answering, not the row it writes.
 */
export interface PlanLimits {
  /** Refills on the 1st of each month, in the user's timezone. */
  energyPerMonth: number;
  storageBytes: number;

  /**
   * Capabilities, F11 §2.
   *
   * `groups` is declared ahead of the feature that will read it. It stays in
   * the table because the table is what the plan *is*; adding a field later is
   * how the two drift apart.
   */
  whatsapp: boolean;
  calendarSync: boolean;
  groups: boolean;
}

const MEGABYTE = 1024 ** 2;
const GIGABYTE = 1024 ** 3;

export const PLAN_LIMITS: Record<PlanTier, PlanLimits> = {
  free: {
    energyPerMonth: 20,
    storageBytes: 50 * MEGABYTE,
    whatsapp: false,
    calendarSync: true,
    groups: false,
  },
  small: {
    energyPerMonth: 100,
    storageBytes: 5 * GIGABYTE,
    whatsapp: true,
    calendarSync: true,
    groups: false,
  },
  pro: {
    energyPerMonth: 300,
    storageBytes: 15 * GIGABYTE,
    whatsapp: true,
    calendarSync: true,
    groups: false,
  },
  max: {
    energyPerMonth: 1000,
    storageBytes: 35 * GIGABYTE,
    whatsapp: true,
    calendarSync: true,
    groups: true,
  },
};

type PlanUser = Pick<User, 'plan' | 'planExpiresAt'> &
  Partial<Pick<User, 'planCanceledAt'>>;

/**
 * Which tier's limits apply right now.
 *
 * A paid plan whose period ended keeps working through the 3-day billing
 * grace and only then falls back to free. Structured data stays available;
 * stored files above the Free allowance enter the separate 7-day retention
 * window.
 */
export function planTier(user: PlanUser, now = new Date()): PlanTier {
  // Grace is for someone who meant to renew. A cancelled plan ends on its date.
  const graceDays = user.planCanceledAt ? 0 : GRACE_PERIOD_DAYS;
  const graceEndsAt = user.planExpiresAt
    ? new Date(user.planExpiresAt.getTime() + graceDays * 86_400_000)
    : null;

  // A paid plan with no expiry at all never lapses; only a date that has
  // passed its grace does.
  const live = !graceEndsAt || graceEndsAt > now;

  if (user.plan === 'max') return live ? 'max' : 'free';
  if (user.plan === 'pro') return live ? 'pro' : 'free';
  if (user.plan === 'small') return live ? 'small' : 'free';

  return 'free';
}

export function planLimits(user: PlanUser, now = new Date()): PlanLimits {
  return PLAN_LIMITS[planTier(user, now)];
}

export function storageLimitBytes(user: PlanUser, now = new Date()): number {
  return planLimits(user, now).storageBytes;
}

export function energyLimit(user: PlanUser, now = new Date()): number {
  return planLimits(user, now).energyPerMonth;
}

/**
 * WhatsApp is available on paid plans. Granting it on the free plan would
 * expose the whole free base to the number-ban risk of F12.
 */
export function canUseWhatsApp(user: PlanUser, now = new Date()): boolean {
  return planLimits(user, now).whatsapp;
}
