export const REMINDER_DUE_JOB = 'reminder.due';
export const MISSED_DIGEST_JOB = 'reminder.missed-digest';

export interface ReminderDueJob {
  itemId: string;
  userId: string;
  /** The occurrence this job was scheduled for, so a stale job can tell. */
  dueAt: string;
  /** BullMQ keeps attemptsMade when an active job is moved back to delayed. */
  attemptsAtOccurrenceStart?: number;
  attemptsPerOccurrence?: number;
}

export interface MissedDigestJob {
  userId: string;
}

/**
 * One job per item, addressed by a stable id so rescheduling replaces rather
 * than adds. Without it a reminder edited three times fires three times.
 *
 * Hyphens and not colons: BullMQ rejects a custom job id containing `:`, and
 * the rejection surfaces as a job that was never queued rather than as an
 * obvious error.
 */
export const reminderJobId = (itemId: string): string => `reminder-${itemId}`;

/** One digest per user, however many reminders were missed. */
export const digestJobId = (userId: string): string => `digest-${userId}`;
