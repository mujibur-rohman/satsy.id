import type { User } from '../../database/entities/index.js';

export const TRIAL_DAYS = 7;
export const GRACE_PERIOD_DAYS = 3;

/** F11 §2. Free is 10 active reminders; Pro and trial are not capped. */
export const FREE_ACTIVE_REMINDERS = 10;

/**
 * F07 §5: attachment storage is a Pro feature. Pro and trial keep 15 GB of
 * what they send; the free plan keeps nothing.
 *
 * "Keeps nothing" is not "cannot send". A free user's photo is still read, its
 * text is still remembered and still searchable — only the object itself is
 * not retained, so there is no file to download later. That is the reading
 * that satisfies F07 §5 without taking away the capture F02 already promised.
 */
export const PRO_STORAGE_BYTES = 15 * 1024 ** 3;

export function storageLimitBytes(
  user: Pick<User, 'plan' | 'planExpiresAt'>,
  now = new Date(),
): number {
  return isProActive(user, now) ? PRO_STORAGE_BYTES : 0;
}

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
