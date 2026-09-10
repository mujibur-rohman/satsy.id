import { Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import { CALENDAR_QUEUE } from '../queue/queue.module.js';
import {
  CALENDAR_FALLBACK_JOB,
  CALENDAR_RENEW_WATCH_JOB,
  CALENDAR_SYNC_JOB,
  type CalendarConnectionJob,
} from './calendar-job.js';
import { CalendarQueue } from './calendar-queue.service.js';
import { CalendarService } from './calendar.service.js';
import { CalendarConnectionsRepository } from './calendar-connections.repository.js';

@Processor(CALENDAR_QUEUE, { concurrency: 5 })
export class CalendarProcessor extends WorkerHost {
  constructor(
    private readonly calendar: CalendarService,
    private readonly connections: CalendarConnectionsRepository,
    private readonly queue: CalendarQueue,
  ) {
    super();
  }

  async process(job: Job<CalendarConnectionJob>): Promise<void> {
    if (job.name === CALENDAR_SYNC_JOB) {
      await this.calendar.syncByUserId(job.data.userId);
      return;
    }
    if (job.name === CALENDAR_RENEW_WATCH_JOB) {
      await this.calendar.ensureWatch(job.data.userId);
      return;
    }
    if (job.name === CALENDAR_FALLBACK_JOB) {
      const userIds = await this.connections.activeUserIds();
      for (const userId of userIds) await this.queue.enqueueSync(userId);
    }
  }
}
