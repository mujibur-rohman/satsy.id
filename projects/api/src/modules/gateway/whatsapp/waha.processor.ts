import { Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import { WAHA_QUEUE } from '../../queue/queue.module.js';
import type { InboundMessage } from '../channel-adapter.js';
import { GatewayService } from '../gateway.service.js';

/** Loaded only by the gateway process, never by send-only workers. */
@Processor(WAHA_QUEUE, { concurrency: 1 })
export class WahaProcessor extends WorkerHost {
  constructor(private readonly gateway: GatewayService) { super(); }
  async process(job: Job<InboundMessage>): Promise<void> {
    await this.gateway.handle({ ...job.data, receivedAt: new Date(job.data.receivedAt) });
  }
}
