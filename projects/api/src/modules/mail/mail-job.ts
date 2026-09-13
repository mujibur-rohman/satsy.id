export const MAIL_SEND_JOB = 'mail.send';

export interface MailMessage {
  to: string | string[];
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
export const mailJobId = (idempotencyKey: string) =>
  `mail-${idempotencyKey.replaceAll(':', '_')}`;
