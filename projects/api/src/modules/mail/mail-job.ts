import type { PlanReminderJob } from '../billing/plan-reminder-window.js';

export const MAIL_SEND_JOB = 'mail.send';

export interface MailMessage {
  to: string | string[];
  /** Revalidated before sending scheduled subscription reminders. */
  subscriptionReminder?: PlanReminderJob;
  subject: string;
  html: string;
  /** Plain-text alternative. Mail without one scores worse in spam filters. */
  text?: string;
  /** Overrides MAIL_REPLY_TO for this message. */
  replyTo?: string;
  /** Shows up in the Resend dashboard, for filtering by kind of email. */
  tags?: { name: string; value: string }[];
}

export interface MailJob extends MailMessage {
  idempotencyKey: string;
}

// BullMQ reserves `:` in custom ids for its own repeatable-job keys.
/** A rendered template addressed to someone, tagged with its kind for the Resend dashboard. */
export function mailMessage(
  to: string,
  email: Pick<MailMessage, 'subject' | 'html' | 'text'>,
  kind: string,
): MailMessage {
  return { to, ...email, tags: [{ name: 'kind', value: kind }] };
}

export const mailJobId = (idempotencyKey: string) =>
  `mail-${idempotencyKey.replaceAll(':', '_')}`;
