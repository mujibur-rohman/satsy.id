import type { User } from '../../database/entities/index.js';

export const TRIAL_DAYS = 7;

/** F11 §2. A trial carries the full Pro feature set, WhatsApp included. */
export function isProActive(
  user: Pick<User, 'plan' | 'planExpiresAt'>,
  now = new Date(),
): boolean {
  if (user.plan === 'pro') {
    return !user.planExpiresAt || user.planExpiresAt > now;
  }

  return (
    user.plan === 'trial' && !!user.planExpiresAt && user.planExpiresAt > now
  );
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
