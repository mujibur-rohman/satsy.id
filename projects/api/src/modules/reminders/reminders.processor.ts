import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import { IsNull, LessThanOrEqual } from 'typeorm';
import type { Item } from '../../database/entities/index.js';
import { DeliveryService } from '../delivery/delivery.service.js';
import { ItemsRepository } from '../items/items.repository.js';
import { nextOccurrence } from '../items/recurrence.js';
import { UsersRepository } from '../users/users.repository.js';
import { REMINDERS_QUEUE } from '../queue/queue.module.js';
import { REMINDER_COPY } from './reminders.copy.js';
import {
  MISSED_DIGEST_JOB,
  REMINDER_DUE_JOB,
  type MissedDigestJob,
  type ReminderDueJob,
} from './reminder-job.js';
import { ReminderSchedulerService } from './reminder-scheduler.service.js';

/**
 * How late a reminder has to be before it is treated as missed rather than
 * merely delayed. F03 targets delivery within 60 seconds of the due time, so
 * five minutes is comfortably past "the queue was busy" and into "the worker
 * was down".
 */
export const LATE_THRESHOLD_MS = 5 * 60 * 1000;

/** Long enough for the rest of a backlog to arrive and join the same digest. */
const DIGEST_DELAY_MS = 30 * 1000;

@Processor(REMINDERS_QUEUE)
export class RemindersProcessor extends WorkerHost {
  private readonly logger = new Logger(RemindersProcessor.name);

  constructor(
    private readonly items: ItemsRepository,
    private readonly users: UsersRepository,
    private readonly delivery: DeliveryService,
    private readonly scheduler: ReminderSchedulerService,
  ) {
    super();
  }

  async process(job: Job<ReminderDueJob | MissedDigestJob>): Promise<void> {
    if (job.name === REMINDER_DUE_JOB) {
      await this.fire(job.data as ReminderDueJob);

      return;
    }

    if (job.name === MISSED_DIGEST_JOB) {
      await this.digest((job.data as MissedDigestJob).userId);
    }
  }

  private async fire(data: ReminderDueJob, now = new Date()): Promise<void> {
    const item = await this.items.findOne(data.userId, { id: data.itemId });

    // Deleted, finished, or already delivered. `notifiedAt` is what makes a
    // worker that died mid-send safe to restart.
    if (
      !item ||
      item.status === 'done' ||
      item.status === 'cancelled' ||
      item.notifiedAt
    ) {
      return;
    }

    const fireAt = item.status === 'snoozed' ? item.snoozedUntil : item.dueAt;

    if (!fireAt) {
      return;
    }

    // The reminder moved after this job was queued. The newer job carries the
    // newer time; this one has nothing left to do.
    if (fireAt.toISOString() !== data.dueAt) {
      return;
    }

    if (now.getTime() - fireAt.getTime() > LATE_THRESHOLD_MS) {
      await this.scheduler.requestMissedDigest(data.userId, DIGEST_DELAY_MS);

      return;
    }

    await this.send(item, now);
  }

  private async send(item: Item, now: Date): Promise<void> {
    const user = await this.users.findById(item.userId);

    if (!user) {
      return;
    }

    // Marked before sending, not after: a crash between the two costs one
    // missed reminder, while the other order costs a duplicate every restart —
    // and a reminder sent twice reads as a broken product.
    await this.items.update(item.userId, { id: item.id }, { notifiedAt: now });

    await this.delivery.deliver(user, {
      text: REMINDER_COPY.due(item.title),
      buttons: REMINDER_COPY.buttons(item.id),
      proactiveKind: 'due',
      idempotencyKey: `due:${item.id}:${fireKey(item, now)}`,
    });

    if (item.recurrence) {
      await this.rollForward(item, now);
    }
  }

  /**
   * F03 §4.3: the next occurrence is scheduled once this one has been
   * delivered, not all of them up front.
   *
   * The occurrence just fired stays behind as its own item so the user still
   * has something to tick off, and the recurring row moves on. Without this a
   * recurring reminder that nobody presses "Selesai" on would fire once and
   * then go quiet for ever.
   */
  private async rollForward(item: Item, now: Date): Promise<void> {
    const from = item.dueAt ?? now;
    const next = item.recurrence
      ? nextOccurrence(item.recurrence, from, from)
      : null;

    if (!next || (item.recurrenceUntil && next > item.recurrenceUntil)) {
      return;
    }

    await this.items.create(item.userId, {
      kind: item.kind,
      title: item.title,
      body: item.body,
      dueAt: item.dueAt,
      priority: item.priority,
      tags: item.tags,
      targetContactId: item.targetContactId,
      targetLabel: item.targetLabel,
      sourceMessageId: item.sourceMessageId,
      notifiedAt: now,
      createdBy: 'system',
    });

    await this.items.update(
      item.userId,
      { id: item.id },
      { dueAt: next, notifiedAt: null, snoozedUntil: null, status: 'active' },
    );

    const rolled = await this.items.findOne(item.userId, { id: item.id });

    if (rolled) {
      await this.scheduler.sync(rolled, now);
    }
  }

  /** One message for everything missed while the worker was down (F03 §5). */
  private async digest(userId: string, now = new Date()): Promise<void> {
    const overdue = await this.items.find(userId, {
      where: {
        kind: 'reminder',
        status: 'active',
        notifiedAt: IsNull(),
        dueAt: LessThanOrEqual(now),
      },
      order: { dueAt: 'ASC' },
    });

    if (overdue.length === 0) {
      return;
    }

    const user = await this.users.findById(userId);

    if (!user) {
      return;
    }

    for (const item of overdue) {
      await this.items.update(userId, { id: item.id }, { notifiedAt: now });
    }

    await this.delivery.deliver(user, {
      text: REMINDER_COPY.missedDigest(overdue.map((item) => item.title)),
      proactiveKind: 'due',
      idempotencyKey: `digest:${userId}:${now.toISOString().slice(0, 16)}`,
    });

    this.logger.log(
      `Sent a digest of ${overdue.length} missed reminders to ${userId}`,
    );
  }
}

/** Distinguishes one occurrence of a recurring reminder from the next. */
function fireKey(item: Item, now: Date): string {
  return (item.dueAt ?? item.snoozedUntil ?? now).toISOString();
}
