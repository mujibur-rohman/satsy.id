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

const CLAIM_COMMAND = 'satsyMailClaim';
const CLAIM_ONCE = `return redis.call('SET', KEYS[1], ARGV[1], 'NX', 'EX', ARGV[2])`;
const CLAIM_TTL_SECONDS = 120 * 86_400;

/**
 * The producer half. Any process can enqueue; only the scheduler sends.
 *
 * Sending never happens inside a request: Resend being slow must not make
 * the API slow, and a failed send must be retried rather than surfaced as a
 * 500 to someone who only clicked a button.
 */
@Injectable()
export class MailQueue {
  private defined = false;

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

  /**
   * For emails found by a sweep that runs every hour. The job id stops
   * duplicates only while the job exists, and Resend only remembers a key for
   * a day, so the key is claimed in Redis for four months first. Returns
   * whether this call queued it.
   *
   * A claim whose enqueue fails is released, so the next sweep tries again
   * instead of the email being lost.
   */
  async enqueueOnce(message: MailMessage, idempotencyKey: string): Promise<boolean> {
    const client = await this.queue.getBackend().client;
    if (!this.defined) {
      client.defineCommand(CLAIM_COMMAND, { numberOfKeys: 1, lua: CLAIM_ONCE });
      this.defined = true;
    }
    const claimKey = `mail:once:${idempotencyKey}`;
    const claimed = await client.runCommand(CLAIM_COMMAND, [
      claimKey,
      Date.now(),
      CLAIM_TTL_SECONDS,
    ]);
    if (!claimed) return false;
    try {
      await this.enqueue(message, idempotencyKey);
      return true;
    } catch (error) {
      await client.del(claimKey).catch(() => undefined);
      throw error;
    }
  }
}
