import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { Queue } from 'bullmq';
import { INGEST_QUEUE } from '../queue/queue.module.js';
import { INGEST_JOB, ingestJobId, type IngestJob } from './ingest-job.js';

/**
 * The producer side of ingestion, used by both the gateway (the moment a voice
 * note arrives) and the agent worker (before it tries to answer one).
 *
 * Every failure is swallowed. Redis being unreachable must not lose the
 * message: the row is already in the database, and the agent worker asks again
 * on its next look, which is also what recovers a job that failed for good.
 */
@Injectable()
export class IngestQueue {
  private readonly logger = new Logger(IngestQueue.name);

  constructor(@InjectQueue(INGEST_QUEUE) private readonly queue: Queue) {}

  async enqueue(userId: string, messageId: string): Promise<void> {
    const jobId = ingestJobId(messageId);

    try {
      const existing = await this.queue.getJob(jobId);

      if (existing) {
        // `add` is ignored for an id that already exists, so a job that has
        // exhausted its attempts would otherwise stay dead for good.
        if (await existing.isFailed()) {
          await existing.retry('failed', {
            resetAttemptsMade: true,
            resetAttemptsStarted: true,
          });
        }

        return;
      }

      await this.queue.add(
        INGEST_JOB,
        { userId, messageId } satisfies IngestJob,
        { jobId },
      );
    } catch (error) {
      this.logger.warn(
        `Could not queue ingestion of message ${messageId}: ${String(error)}`,
      );
    }
  }
}
