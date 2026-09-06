import type { User } from '../../database/entities/index.js';

export const TRIAL_DAYS = 7;
export const GRACE_PERIOD_DAYS = 3;

/** F11 §2. Free is 10 active reminders; Pro and trial are not capped. */
export const FREE_ACTIVE_REMINDERS = 10;

/** F11 §2. A trial carries the full Pro feature set, WhatsApp included. */
export function isProActive(
  user: Pick<User, 'plan' | 'planExpiresAt'>,
  now = new Date(),
): boolean {
  const graceEndsAt = user.planExpiresAt
    ? new Date(user.planExpiresAt.getTime() + GRACE_PERIOD_DAYS * 86_400_000)
    : null;

  if (user.plan === 'pro') {
    return !graceEndsAt || graceEndsAt > now;
  }

  return user.plan === 'trial' && !!graceEndsAt && graceEndsAt > now;
}

/**
 * F01 §4.5: WhatsApp is Pro and trial only. Withholding it during the trial
 * would remove the main reason anyone tries Pro; granting it on the free plan
 * would expose the whole free base to the number-ban risk of F12.
 */
export function canUseWhatsApp(
  user: Pick<User, 'plan' | 'planExpiresAt'>,
  now = new Date(),
): boolean {
  return isProActive(user, now);
}

/** F11 §2: one trial per Google account, and deleting the account does not reset it. */
export function canStartTrial(user: Pick<User, 'trialUsedAt'>): boolean {
  return user.trialUsedAt === null;
}

export function trialExpiryFrom(now = new Date()): Date {
  return new Date(now.getTime() + TRIAL_DAYS * 24 * 60 * 60 * 1000);
}

/**
 * How many active reminders the plan allows, or null for no cap.
 *
 * A user who drops back to free keeps the reminders they already have — F03 §7
 * caps creation, not existing rows. Deleting somebody's reminders because
 * their trial ended would be the product breaking a promise it already made.
 */
export function activeReminderLimit(
  user: Pick<User, 'plan' | 'planExpiresAt'>,
  now = new Date(),
): number | null {
  return isProActive(user, now) ? null : FREE_ACTIVE_REMINDERS;
}
