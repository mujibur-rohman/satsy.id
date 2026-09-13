import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { MAIL_QUEUE } from '../queue/queue.module.js';
import {
  MAIL_SEND_JOB,
  mailJobId,
  type MailJob,
  type MailMessage,
} from './mail-job.js';

/**
 * The producer half. Any process can enqueue; only the scheduler sends.
 *
 * Sending never happens inside a request: Resend being slow must not make
 * the API slow, and a failed send must be retried rather than surfaced as a
 * 500 to someone who only clicked a button.
 */
@Injectable()
export class MailQueue {
  constructor(@InjectQueue(MAIL_QUEUE) private readonly queue: Queue) {}

  /**
   * `idempotencyKey` names the email, not the attempt — e.g.
   * `invoice-paid:<invoiceId>`. Enqueuing the same key twice while the first
   * job is still around adds nothing.
   */
  async enqueue(message: MailMessage, idempotencyKey: string): Promise<void> {
    await this.queue.add(
      MAIL_SEND_JOB,
      { ...message, idempotencyKey } satisfies MailJob,
      { jobId: mailJobId(idempotencyKey) },
    );
  }
}
