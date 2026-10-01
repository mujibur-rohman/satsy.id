import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue, type Job, type JobType } from 'bullmq';
import {
  AGENT_QUEUE,
  CALENDAR_QUEUE,
  GROUPS_QUEUE,
  INGEST_QUEUE,
  MAIL_QUEUE,
  REMINDERS_QUEUE,
  WAHA_QUEUE,
} from '../../queue/queue.module.js';
import { filterJobPayload } from '../constants/queue-payload-whitelist.constant.js';

/** Pausing either queue holds back reminders, which §4.3 treats as a product defect. */
export const PROTECTED_QUEUES = new Set([REMINDERS_QUEUE, GROUPS_QUEUE]);

const STACK_LINES = 10;

export interface QueueCounts {
  name: string;
  paused: boolean;
  waiting: number;
  active: number;
  delayed: number;
  failed: number;
  completed: number;
  /**
   * Age of the oldest waiting job, in seconds.
   *
   * More telling than the waiting count. Fifty jobs that arrived a second ago
   * is a healthy burst; three that have waited ten minutes is a worker that
   * stopped consuming, and only this number tells them apart.
   */
  oldestWaitingSeconds: number | null;
}

@Injectable()
export class AdminQueuesService {
  private readonly queues: Map<string, Queue>;

  constructor(
    @InjectQueue(REMINDERS_QUEUE) reminders: Queue,
    @InjectQueue(AGENT_QUEUE) agent: Queue,
    @InjectQueue(INGEST_QUEUE) ingest: Queue,
    @InjectQueue(WAHA_QUEUE) waha: Queue,
    @InjectQueue(CALENDAR_QUEUE) calendar: Queue,
    @InjectQueue(MAIL_QUEUE) mail: Queue,
    @InjectQueue(GROUPS_QUEUE) groups: Queue,
  ) {
    this.queues = new Map(
      [reminders, agent, ingest, waha, calendar, mail, groups].map((queue) => [
        queue.name,
        queue,
      ]),
    );
  }

  names(): string[] {
    return [...this.queues.keys()];
  }

  async counts(): Promise<QueueCounts[]> {
    return Promise.all(
      [...this.queues.values()].map(async (queue) => {
        const [counts, paused, waiting] = await Promise.all([
          queue.getJobCounts(
            'waiting',
            'active',
            'delayed',
            'failed',
            'completed',
          ),
          queue.isPaused(),
          queue.getJobs(['waiting'], 0, 0, true),
        ]);

        const oldest = waiting[0];

        return {
          name: queue.name,
          paused,
          waiting: counts.waiting ?? 0,
          active: counts.active ?? 0,
          delayed: counts.delayed ?? 0,
          failed: counts.failed ?? 0,
          completed: counts.completed ?? 0,
          oldestWaitingSeconds: oldest?.timestamp
            ? Math.max(0, Math.round((Date.now() - oldest.timestamp) / 1000))
            : null,
        };
      }),
    );
  }

  async jobs(name: string, state: JobType, page: number, limit: number) {
    const queue = this.queue(name);
    const start = (page - 1) * limit;
    const jobs = await queue.getJobs([state], start, start + limit - 1, false);

    return jobs.map((job) => this.view(queue.name, job));
  }

  async retry(name: string, id: string): Promise<void> {
    const job = await this.job(name, id);
    await job.retry();
  }

  async retryFailed(name: string): Promise<number> {
    const queue = this.queue(name);
    const failed = await queue.getJobs(['failed'], 0, 999, false);

    await Promise.all(failed.map((job) => job.retry()));

    return failed.length;
  }

  async remove(name: string, id: string): Promise<void> {
    const job = await this.job(name, id);
    await job.remove();
  }

  async pause(name: string): Promise<void> {
    await this.queue(name).pause();
  }

  async resume(name: string): Promise<void> {
    await this.queue(name).resume();
  }

  /**
   * §4.3. Completed jobs are removed on completion, so BullMQ's own metrics
   * are the only record of throughput. One point per minute, newest first.
   */
  async throughput(name: string, minutes = 60) {
    const queue = this.queue(name);
    const metrics = await queue.getMetrics('completed', 0, minutes - 1);

    return {
      count: metrics.count,
      perMinute: metrics.data,
    };
  }

  private view(queue: string, job: Job) {
    const stack = job.stacktrace?.[0]?.split('\n').slice(0, STACK_LINES) ?? [];

    return {
      id: job.id,
      name: job.name,
      attempts: job.attemptsMade,
      // Never `job.data`. An agent payload carries the message a person typed.
      data: filterJobPayload(queue, job.data),
      failedReason: job.failedReason ?? null,
      stack,
      createdAt: job.timestamp ? new Date(job.timestamp).toISOString() : null,
      processedAt: job.processedOn
        ? new Date(job.processedOn).toISOString()
        : null,
      finishedAt: job.finishedOn
        ? new Date(job.finishedOn).toISOString()
        : null,
    };
  }

  private queue(name: string): Queue {
    const queue = this.queues.get(name);

    if (!queue) {
      throw new BadRequestException(`Antrian "${name}" tidak dikenal`);
    }

    return queue;
  }

  private async job(name: string, id: string): Promise<Job> {
    const job = await this.queue(name).getJob(id);

    if (!job) {
      throw new NotFoundException(`Job ${id} tidak ada di antrian ${name}`);
    }

    return job;
  }
}
