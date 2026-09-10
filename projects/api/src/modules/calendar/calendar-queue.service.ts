import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { CALENDAR_QUEUE } from '../queue/queue.module.js';
import {
  CALENDAR_FALLBACK_JOB,
  CALENDAR_RENEW_WATCH_JOB,
  CALENDAR_SYNC_JOB,
  calendarRenewJobId,
  calendarSyncJobId,
  type CalendarConnectionJob,
} from './calendar-job.js';

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;
const RENEW_BEFORE_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class CalendarQueue {
  private readonly logger = new Logger(CalendarQueue.name);

  constructor(@InjectQueue(CALENDAR_QUEUE) private readonly queue: Queue) {}

  async enqueueSync(userId: string): Promise<void> {
    await this.enqueueUnique(
      CALENDAR_SYNC_JOB,
      { userId },
      calendarSyncJobId(userId),
    );
  }

  async scheduleRenewal(userId: string, expiresAt: Date): Promise<void> {
    const jobId = calendarRenewJobId(userId);
    try {
      await this.queue.remove(jobId);
      await this.queue.add(
        CALENDAR_RENEW_WATCH_JOB,
        { userId } satisfies CalendarConnectionJob,
        {
          jobId,
          delay: Math.max(
            0,
            expiresAt.getTime() - Date.now() - RENEW_BEFORE_MS,
          ),
        },
      );
    } catch (error) {
      this.logger.warn(
        `Could not schedule Calendar watch renewal for ${userId}: ${String(error)}`,
      );
    }
  }

  async ensureFallback(): Promise<void> {
    await this.queue.upsertJobScheduler(
      'calendar-fallback-15m',
      { every: FIFTEEN_MINUTES_MS },
      { name: CALENDAR_FALLBACK_JOB, data: {} },
    );
  }

  private async enqueueUnique(
    name: string,
    data: CalendarConnectionJob,
    jobId: string,
  ): Promise<void> {
    try {
      const existing = await this.queue.getJob(jobId);
      if (existing) {
        if (await existing.isFailed()) {
          await existing.retry('failed', {
            resetAttemptsMade: true,
            resetAttemptsStarted: true,
          });
        }
        return;
      }
      await this.queue.add(name, data, { jobId });
    } catch (error) {
      this.logger.warn(
        `Could not queue ${name} for ${data.userId}: ${String(error)}`,
      );
    }
  }
}
