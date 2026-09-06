import { Processor, WorkerHost } from '@nestjs/bullmq';
import { DelayedError, type Job } from 'bullmq';
import { AGENT_QUEUE } from '../queue/queue.module.js';
import {
  CONVERSATION_JOB,
  type ConversationJob,
} from './conversation-queue.service.js';
import { ConversationWorker } from './conversation-worker.service.js';

@Processor(AGENT_QUEUE, { concurrency: 4 })
export class ConversationProcessor extends WorkerHost {
  constructor(private readonly conversations: ConversationWorker) {
    super();
  }

  async process(job: Job<ConversationJob>, token?: string): Promise<void> {
    if (job.name !== CONVERSATION_JOB)
      throw new Error(`Unknown agent job: ${job.name}`);
    if ((await this.conversations.run(job.data)) === 'waiting') {
      // Waiting for a previous turn is not an AI/delivery failure and must
      // not consume the job's retry attempts.
      await job.moveToDelayed(Date.now() + 1000, token);
      throw new DelayedError();
    }
  }
}
