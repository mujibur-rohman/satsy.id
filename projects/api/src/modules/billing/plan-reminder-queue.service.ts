import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { PLAN_REMINDERS_QUEUE } from '../queue/queue.module.js';
import { reminderKey, type PlanReminderJob } from './plan-reminder-window.js';

@Injectable()
export class PlanReminderQueue {
  constructor(
    @InjectQueue(PLAN_REMINDERS_QUEUE) private readonly queue: Queue,
  ) {}

  async enqueue(data: PlanReminderJob): Promise<void> {
    const job = await this.queue.add('plan.reminder', data, {
      jobId: reminderKey(data).replaceAll(':', '_'),
      attempts: 5,
      backoff: { type: 'exponential', delay: 30_000 },
      // Sweeps and process restarts must not resend a completed reminder.
      removeOnComplete: { age: 120 * 86_400 },
      removeOnFail: false,
    });
    if (await job.isFailed()) await job.retry();
  }
}
