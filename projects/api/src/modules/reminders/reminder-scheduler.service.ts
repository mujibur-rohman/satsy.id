import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { Queue } from 'bullmq';
import type { Item } from '../../database/entities/index.js';
import { deferUntilCommit } from '../../database/transaction-context.js';
import { firstOccurrence } from '../items/recurrence.js';
import { REMINDERS_QUEUE } from '../queue/queue.module.js';
import {
  MISSED_DIGEST_JOB,
  REMINDER_DUE_JOB,
  REMINDER_LEAD_JOB,
  digestJobId,
  leadJobId,
  reminderJobId,
  type MissedDigestJob,
  type ReminderDueJob,
  type ReminderLeadJob,
} from './reminder-job.js';

/**
 * The producer side: puts a delayed job on the queue when a reminder is
 * created, moves it when the reminder moves, and takes it off when the
 * reminder is finished or deleted.
 *
 * Every failure here is swallowed and logged rather than thrown. Redis being
 * unreachable must not stop a user from creating a reminder — a reminder that
 * exists but is not scheduled can be recovered by the missed-reminder sweep,
 * while a reminder that was refused is simply lost.
 */
@Injectable()
export class ReminderSchedulerService {
  private readonly logger = new Logger(ReminderSchedulerService.name);

  constructor(@InjectQueue(REMINDERS_QUEUE) private readonly queue: Queue) {}

  /** Schedules, reschedules or cancels according to the item's current state. */
  async sync(item: Item, timeZone: string, now = new Date()): Promise<void> {
    if (
      deferUntilCommit(`reminder:${item.id}`, () => this.sync(item, timeZone))
    )
      return;
    const shouldFireDue =
      item.kind === 'reminder' &&
      item.status !== 'done' &&
      item.status !== 'cancelled' &&
      item.status !== 'archived' &&
      !item.deletedAt &&
      !item.notifiedAt;

    const fireAt = item.status === 'snoozed' ? item.snoozedUntil : item.dueAt;

    if (!shouldFireDue || !fireAt) {
      await this.cancelDue(item.id);
    } else {
      await this.schedule(item.id, item.userId, fireAt, now);
    }

    await this.scheduleHeadsUp(item, timeZone, now);
  }

  /** Public so recovery and a recurring due job can restore the next lead. */
  async scheduleHeadsUp(
    item: Item,
    timeZone: string,
    now = new Date(),
  ): Promise<void> {
    const fireAt = leadOccurrence(item, timeZone, now);
    if (!fireAt) {
      await this.cancelLead(item.id);
      return;
    }
    await this.scheduleLead(item, fireAt, now);
  }

  /**
   * The heads-up, when the item asks for one.
   *
   * Skipped for a snoozed item: "tunda 1 jam" is the user naming the moment
   * they want to hear from us, and answering it fifteen minutes early is
   * exactly the pestering the snooze was asking us to stop. Skipped too when
   * the lead time has already gone by — a reminder made ten minutes before it
   * is due gets one message, not two at once.
   */
  private async scheduleLead(
    item: Item,
    fireAt: Date,
    now: Date,
  ): Promise<void> {
    const lead = item.leadMinutes ?? 0;
    const leadAt = new Date(fireAt.getTime() - lead * 60_000);

    if (lead <= 0 || item.status === 'snoozed' || leadAt <= now) {
      await this.cancelLead(item.id);

      return;
    }

    const jobId = leadJobId(item.id);

    try {
      await this.queue.remove(jobId);
      await this.queue.add(
        REMINDER_LEAD_JOB,
        {
          itemId: item.id,
          userId: item.userId,
          dueAt: fireAt.toISOString(),
          leadMinutes: lead,
        } satisfies ReminderLeadJob,
        { jobId, delay: leadAt.getTime() - now.getTime() },
      );
    } catch (error) {
      this.logger.error(
        `Could not schedule the heads-up for item ${item.id}: ${String(error)}`,
      );
    }
  }

  async cancel(itemId: string): Promise<void> {
    if (deferUntilCommit(`reminder:${itemId}`, () => this.cancel(itemId)))
      return;
    await this.cancelDue(itemId);
    await this.cancelLead(itemId);
  }

  private async cancelDue(itemId: string): Promise<void> {
    try {
      await this.queue.remove(reminderJobId(itemId));
    } catch (error) {
      this.logger.warn(
        `Could not cancel job for item ${itemId}: ${String(error)}`,
      );
    }
  }

  private async cancelLead(itemId: string): Promise<void> {
    try {
      await this.queue.remove(leadJobId(itemId));
    } catch (error) {
      this.logger.warn(
        `Could not cancel the heads-up for item ${itemId}: ${String(error)}`,
      );
    }
  }

  /** Asks for a digest of everything this user missed. Repeat calls collapse into one job. */
  async requestMissedDigest(userId: string, delayMs: number): Promise<void> {
    try {
      await this.queue.add(
        MISSED_DIGEST_JOB,
        { userId } satisfies MissedDigestJob,
        { jobId: digestJobId(userId), delay: delayMs },
      );
    } catch (error) {
      this.logger.warn(
        `Could not queue missed digest for ${userId}: ${String(error)}`,
      );
    }
  }

  private async schedule(
    itemId: string,
    userId: string,
    fireAt: Date,
    now: Date,
  ): Promise<void> {
    const jobId = reminderJobId(itemId);

    try {
      // Remove first: BullMQ ignores `add` for an id that already exists, so
      // without this an edited reminder would keep its old time.
      await this.queue.remove(jobId);
      await this.queue.add(
        REMINDER_DUE_JOB,
        {
          itemId,
          userId,
          dueAt: fireAt.toISOString(),
        } satisfies ReminderDueJob,
        { jobId, delay: Math.max(0, fireAt.getTime() - now.getTime()) },
      );
    } catch (error) {
      this.logger.error(`Could not schedule item ${itemId}: ${String(error)}`);
    }
  }
}

function leadOccurrence(item: Item, timeZone: string, now: Date): Date | null {
  const active =
    (item.kind === 'reminder' || item.kind === 'event') &&
    item.status !== 'done' &&
    item.status !== 'cancelled' &&
    item.status !== 'archived' &&
    !item.deletedAt;
  if (!active) return null;

  const fireAt = item.status === 'snoozed' ? item.snoozedUntil : item.dueAt;
  if (!fireAt || item.kind !== 'event' || !item.recurrence) return fireAt;

  const lead = item.leadMinutes ?? 0;
  const earliest = new Date(now.getTime() + lead * 60_000 + 1);
  const occurrence = firstOccurrence(
    item.recurrence,
    fireAt,
    earliest,
    timeZone,
  );
  if (
    !occurrence ||
    (item.recurrenceUntil && occurrence > item.recurrenceUntil)
  ) {
    return null;
  }
  return occurrence;
}
