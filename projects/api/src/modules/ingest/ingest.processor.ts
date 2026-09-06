import { Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import { INGEST_QUEUE } from '../queue/queue.module.js';
import { INGEST_JOB, type IngestJob } from './ingest-job.js';
import { IngestWorker } from './ingest.worker.service.js';

/**
 * Four at a time: the work is a download, an upload and a model call, so it
 * waits far more than it computes, and a voice note behind three others still
 * has to answer inside the ten seconds F02 §12 allows.
 */
@Processor(INGEST_QUEUE, { concurrency: 4 })
export class IngestProcessor extends WorkerHost {
  constructor(private readonly ingest: IngestWorker) {
    super();
  }

  async process(job: Job<IngestJob>): Promise<void> {
    if (job.name !== INGEST_JOB) {
      throw new Error(`Unknown ingest job: ${job.name}`);
    }

    await this.ingest.run(job.data);
  }
}
