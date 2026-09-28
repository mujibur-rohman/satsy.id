import { Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import type { InboundMessage } from '../gateway/channel-adapter.js';
import { GROUPS_QUEUE } from '../queue/queue.module.js';
import { GroupsService } from './groups.service.js';

@Processor(GROUPS_QUEUE, { concurrency: 4 })
export class GroupsProcessor extends WorkerHost {
  constructor(private readonly groups: GroupsService) {
    super();
  }

  process(job: Job<InboundMessage>): Promise<void> {
    if (job.name === 'group.reminder')
      return this.groups.deliverReminder(
        (job.data as unknown as { itemId: string }).itemId,
      );
    if (job.name !== 'group.turn')
      throw new Error(`Unknown group job: ${job.name}`);
    // Jobs created before the workspace cutover enter the shared agent path.
    return this.groups.handle(job.data);
  }
}
