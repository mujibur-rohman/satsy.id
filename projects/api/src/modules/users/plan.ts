import type { User } from '../../database/entities/index.js';

export const TRIAL_DAYS = 7;
export const GRACE_PERIOD_DAYS = 3;

/**
 * The three tiers of F11 §2. `trial` is not one of them: a trial carries the
 * Pro feature set, so it resolves to `pro` everywhere below.
 */
export const PLAN_TIERS = ['free', 'pro', 'max'] as const;
export type PlanTier = (typeof PLAN_TIERS)[number];

/**
 * Everything a plan allows, in one table.
 *
 * `null` means no cap. Two shapes of limit live here and they are enforced
 * differently — see the comment on `PlanLimits`.
 */
export interface PlanLimits {
  /**
   * Rate limits: they refill on their own, and are counted in
   * `usage_counters` against a period in the user's timezone.
   */
  remindersPerDay: number | null;
  tasksPerDay: number | null;
  eventsPerMonth: number | null;
  aiTurnsPerMonth: number;

  /**
   * Stock limits: they describe how much exists right now, and are counted
   * live from the owning table. A counter would drift the moment a user
   * deletes something, and "I deleted a note and it still says I'm full" is a
   * bug report, correctly filed.
   */
  notes: number | null;
  contacts: number | null;
  storageBytes: number;

  /**
   * Capabilities, F11 §2.
   *
   * `calendarSync` and `groups` are declared here ahead of the features that
   * will read them — F05 is phase 2 and group chat is what F13 became once it
   * moved into Max. They stay in the table because the table is what the plan
   * *is*; adding a field later is how the two drift apart.
   */
  whatsapp: boolean;
  voice: boolean;
  files: boolean;
  calendarSync: boolean;
  groups: boolean;
}

const GIGABYTE = 1024 ** 3;

/**
 * F11 §2 and §"Batas wajar pakai". The AI-turn budgets are not marketing
 * numbers: 400 and 700 sit just under the break-even points of ~402 and ~715
 * turns computed in 05-unit-economics.md §5 and §5b.
 *
 * The free budget of 60 is tighter than its daily caps imply, deliberately. A
 * free user who really creates 3 reminders and 3 tasks every day would reach
 * ~180 turns a month, which costs more per free user than the acquisition
 * budget allows (05 §6). The daily caps keep the habit; the monthly budget
 * keeps the business.
 */
export const PLAN_LIMITS: Record<PlanTier, PlanLimits> = {
  free: {
    remindersPerDay: 3,
    tasksPerDay: 3,
    eventsPerMonth: 3,
    aiTurnsPerMonth: 60,
    notes: 5,
    contacts: 3,
    storageBytes: 0,
    whatsapp: false,
    voice: false,
    files: false,
    calendarSync: false,
    groups: false,
  },
  pro: {
    remindersPerDay: null,
    tasksPerDay: 15,
    eventsPerMonth: 10,
    aiTurnsPerMonth: 400,
    notes: 50,
    contacts: null,
    storageBytes: 15 * GIGABYTE,
    whatsapp: true,
    voice: true,
    files: true,
    calendarSync: true,
    groups: false,
  },
  max: {
    remindersPerDay: null,
    tasksPerDay: null,
    eventsPerMonth: null,
    aiTurnsPerMonth: 700,
    notes: null,
    contacts: null,
    storageBytes: 35 * GIGABYTE,
    whatsapp: true,
    voice: true,
    files: true,
    calendarSync: true,
    groups: true,
  },
};

/** F11 §2: one trial, and it is a trial of Pro rather than of Max. */
export const TRIAL_AI_TURNS = 150;

type PlanUser = Pick<User, 'plan' | 'planExpiresAt'> &
  Partial<Pick<User, 'planCanceledAt'>>;
type StoredFileAccessUser = PlanUser & Pick<User, 'storagePurgeAt'>;

/**
 * Which tier's limits apply right now.
 *
 * A paid plan whose period ended keeps working through the 3-day billing
 * grace and only then falls back to free. Structured data stays available;
 * stored file objects enter the separate 7-day retention window.
 */
export function planTier(user: PlanUser, now = new Date()): PlanTier {
  // Grace is for someone who meant to renew. A cancelled plan ends on its date.
  const graceDays = user.planCanceledAt ? 0 : GRACE_PERIOD_DAYS;
  const graceEndsAt = user.planExpiresAt
    ? new Date(user.planExpiresAt.getTime() + graceDays * 86_400_000)
    : null;

  // A paid plan with no expiry at all never lapses; only a date that has
  // passed its grace does. A trial is the exception — it is defined by its
  // end date, so a trial without one has already ended.
  const live = !graceEndsAt || graceEndsAt > now;

  if (user.plan === 'max') return live ? 'max' : 'free';
  if (user.plan === 'pro') return live ? 'pro' : 'free';
  if (user.plan === 'trial') return graceEndsAt && live ? 'pro' : 'free';

  return 'free';
}

export function planLimits(user: PlanUser, now = new Date()): PlanLimits {
  return PLAN_LIMITS[planTier(user, now)];
}

export function storageLimitBytes(user: PlanUser, now = new Date()): number {
  return planLimits(user, now).storageBytes;
}

/**
 * F01 §4.5: WhatsApp is Pro, Max and trial only. Withholding it during the
 * trial would remove the main reason anyone tries Pro; granting it on the free
 * plan would expose the whole free base to the number-ban risk of F12.
 */
export function canUseWhatsApp(user: PlanUser, now = new Date()): boolean {
  return planLimits(user, now).whatsapp;
}

/**
 * F02 §4 and F07 §"Penyimpanan": the free plan takes no voice notes, photos
 * or documents at all — not a smaller quota of them.
 *
 * The expensive half of a media capture is reading it, not keeping it. An
 * earlier design let free users' files be read and simply not retained, which
 * spent the speech-to-text and multimodal calls and saved only the object
 * storage. It was also the harder thing to explain: "your file is readable but
 * you can never get it back" reads as a broken product.
 */
export function canSendMedia(user: PlanUser, now = new Date()): boolean {
  return planLimits(user, now).files;
}

/**
 * A user who has just returned to Free cannot upload new media, but can still
 * retrieve previously stored objects until the seven-day retention deadline.
 * Paid access wins regardless of whether a stale deadline is present; every
 * upgrade path clears that deadline as well.
 */
export function canAccessStoredFiles(
  user: StoredFileAccessUser,
  now = new Date(),
): boolean {
  return (
    canSendMedia(user, now) ||
    (user.storagePurgeAt !== null && user.storagePurgeAt > now)
  );
}

export function canUseVoice(user: PlanUser, now = new Date()): boolean {
  return planLimits(user, now).voice;
}

/** A live account can start its trial only once. */
export function canStartTrial(user: Pick<User, 'trialUsedAt'>): boolean {
  return user.trialUsedAt === null;
}

export function trialExpiryFrom(now = new Date()): Date {
  return new Date(now.getTime() + TRIAL_DAYS * 24 * 60 * 60 * 1000);
}

/**
 * How many notes and remembered facts the plan holds, or null for no cap.
 *
 * This counts what the user deliberately saved. Document chunks are excluded
 * and bounded by the storage quota instead: one 30-page PDF produces dozens of
 * chunks, and counting them would let a single upload exhaust a Pro user's
 * "50 notes" — which would make the number meaningless (F06 §2).
 */
export function noteLimit(user: PlanUser, now = new Date()): number | null {
  return planLimits(user, now).notes;
}

export function contactLimit(user: PlanUser, now = new Date()): number | null {
  return planLimits(user, now).contacts;
}
