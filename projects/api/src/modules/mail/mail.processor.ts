import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import { MAIL_QUEUE } from '../queue/queue.module.js';
import type { MailJob } from './mail-job.js';
import { ResendClient } from './resend.client.js';

// Resend's default API rate limit is 2 requests per second per team. Holding
// the pace here keeps a burst in the queue instead of turning it into 429s.
@Processor(MAIL_QUEUE, { concurrency: 2, limiter: { max: 2, duration: 1000 } })
export class MailProcessor extends WorkerHost {
  private readonly logger = new Logger(MailProcessor.name);

  constructor(private readonly resend: ResendClient) {
    super();
  }

  async process(job: Job<MailJob>): Promise<void> {
    const { idempotencyKey, ...message } = job.data;
    const id = await this.resend.send(message, idempotencyKey);
    if (id) this.logger.log(`Mail ${idempotencyKey} accepted by Resend as ${id}`);
  }
}
