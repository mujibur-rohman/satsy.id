import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { DelayedError, type Job } from 'bullmq';
import type { Item } from '../../database/entities/index.js';
import { DeliveryService } from '../delivery/delivery.service.js';
import { ItemsRepository } from '../items/items.repository.js';
import { firstOccurrence, nextOccurrence } from '../items/recurrence.js';
import { UsersRepository } from '../users/users.repository.js';
import { UserPreferencesRepository } from '../users/user-preferences.repository.js';
import { REMINDERS_QUEUE } from '../queue/queue.module.js';
import { toShortClock } from '../agent/local-time.js';
import { reminderCopy } from './reminders.copy.js';
import {
  MISSED_DIGEST_JOB,
  REMINDER_DUE_JOB,
  REMINDER_LEAD_JOB,
  type MissedDigestJob,
  type ReminderDueJob,
  type ReminderLeadJob,
} from './reminder-job.js';
import { ReminderSchedulerService } from './reminder-scheduler.service.js';
import { InactivityPolicy } from './inactivity.policy.js';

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
    private readonly preferences: UserPreferencesRepository,
    private readonly delivery: DeliveryService,
    private readonly scheduler: ReminderSchedulerService,
    private readonly inactivity: InactivityPolicy,
  ) {
    super();
  }

  async process(
    job: Job<ReminderDueJob | ReminderLeadJob | MissedDigestJob>,
    token?: string,
  ): Promise<void> {
    if (job.name === REMINDER_DUE_JOB) {
      const data = job.data as ReminderDueJob;
      // BullMQ counts failures over the lifetime of the reused job. Give each
      // occurrence its own retry budget while retaining that lifetime counter.
      const attemptsPerOccurrence =
        data.attemptsPerOccurrence ?? job.opts.attempts ?? 0;
      job.opts.attempts =
        attemptsPerOccurrence + (data.attemptsAtOccurrenceStart ?? 0);
      // updateData may have succeeded before moveToDelayed failed. A worker
      // retry then carries the next occurrence and must wait for its due time.
      if ((await job.isActive()) && Date.parse(data.dueAt) > Date.now()) {
        await job.moveToDelayed(Date.parse(data.dueAt), token);
        throw new DelayedError();
      }
      await this.fire(data);

      // A running job cannot be removed/re-added: BullMQ holds its lock.
      // Reuse it for the next occurrence instead. This also repairs a retry
      // after the database committed but the queue update failed.
      const current = await this.items.findOne(data.userId, {
        id: data.itemId,
      });
      const nextAt = current && pendingFireAt(current);
      if (current && nextAt && nextAt.toISOString() !== data.dueAt) {
        const timezone = await this.timezoneOf(data.userId);
        await this.scheduler.scheduleHeadsUp(current, timezone);
        if (await job.isActive()) {
          await job.updateData({
            ...data,
            dueAt: nextAt.toISOString(),
            attemptsPerOccurrence,
            attemptsAtOccurrenceStart: job.attemptsMade,
          });
          await job.moveToDelayed(nextAt.getTime(), token);
          throw new DelayedError();
        }
        await this.scheduler.sync(current, timezone);
      }
      return;
    }

    if (job.name === REMINDER_LEAD_JOB) {
      const data = job.data as ReminderLeadJob;
      const attemptsPerOccurrence =
        data.attemptsPerOccurrence ?? job.opts.attempts ?? 0;
      job.opts.attempts =
        attemptsPerOccurrence + (data.attemptsAtOccurrenceStart ?? 0);
      const leadAt = Date.parse(data.dueAt) - data.leadMinutes * 60_000;
      // updateData may have succeeded while moveToDelayed failed. On retry,
      // keep the next occurrence asleep instead of sending its lead early.
      if ((await job.isActive()) && leadAt > Date.now()) {
        await job.moveToDelayed(leadAt, token);
        throw new DelayedError();
      }
      const item = await this.headsUp(data);
      const timezone = item ? await this.timezoneOf(data.userId) : null;
      const nextAt =
        item &&
        timezone &&
        nextEventLead(item, data.dueAt, timezone, new Date());
      if (item && timezone && nextAt) {
        if (await job.isActive()) {
          await job.updateData({
            ...data,
            dueAt: nextAt.toISOString(),
            attemptsPerOccurrence,
            attemptsAtOccurrenceStart: job.attemptsMade,
          });
          await job.moveToDelayed(
            nextAt.getTime() - data.leadMinutes * 60_000,
            token,
          );
          throw new DelayedError();
        }
        await this.scheduler.scheduleHeadsUp(item, timezone);
      }

      return;
    }

    if (job.name === MISSED_DIGEST_JOB) {
      await this.digest((job.data as MissedDigestJob).userId);
    }
  }

  /** A recurrence rule is walked on its owner's wall clock, never on UTC. */
  private async timezoneOf(userId: string): Promise<string> {
    return (await this.users.findById(userId))?.timezone ?? 'Asia/Jakarta';
  }

  /**
   * The message before the hour. It touches nothing: no `notified_at`, no
   * rolling the recurrence forward, no digest when it runs late. The due job
   * still owns all of that, and this one is only allowed to say something.
   *
   * Running late here means saying "15 menit lagi" after the thing has
   * started, so a late heads-up is dropped rather than sent.
   */
  private async headsUp(
    data: ReminderLeadJob,
    now = new Date(),
  ): Promise<Item | null> {
    const user = await this.users.findById(data.userId);
    if (!user) return null;
    const persona = (await this.preferences.find(user.id))?.persona ?? 'ramah';
    const copy = reminderCopy(user.locale);

    const item = await this.items.findOne(data.userId, { id: data.itemId });
    const fireAt = item && pendingLeadAt(item, data.dueAt, user.timezone);

    if (!item || !fireAt || fireAt.toISOString() !== data.dueAt) return null;
    if (item.leadMinutes !== data.leadMinutes) return null;
    if (now >= fireAt) return item;

    // The farewell belongs to the due path alone, so it is sent exactly once.
    // Here a quiet account simply gets nothing.
    if ((await this.inactivity.gate(user, now)) !== 'send') return item;

    await this.delivery.deliver(user, {
      text: copy.soon(item.title, data.leadMinutes, persona),
      buttons: item.kind === 'reminder' ? copy.leadButtons(item.id) : undefined,
      proactiveKind: 'due',
      idempotencyKey: `lead:${item.id}:${fireAt.toISOString()}`,
    });
    return item;
  }

  private async fire(data: ReminderDueJob, now = new Date()): Promise<void> {
    const user = await this.users.findById(data.userId);
    if (!user) return;
    const persona = (await this.preferences.find(user.id))?.persona ?? 'ramah';
    const copy = reminderCopy(user.locale);

    await this.items.withLockedItems(
      data.userId,
      [data.itemId],
      async ([item], items) => {
        const fireAt = item && pendingFireAt(item);
        if (!item || !fireAt || fireAt.toISOString() !== data.dueAt) return;

        if (now.getTime() - fireAt.getTime() > LATE_THRESHOLD_MS) {
          await this.scheduler.requestMissedDigest(
            data.userId,
            DIGEST_DELAY_MS,
          );
          return;
        }

        // A failed send rolls back without a delivery marker, so BullMQ can retry.
        const gate = await this.inactivity.gate(user, now);

        // Recorded before the send, and even when nothing is sent. Leaving
        // `notified_at` empty would keep rescheduling this occurrence and pile
        // every paused one into the missed digest, which then arrives as a
        // single wall of text the moment the user comes back — the opposite of
        // the point. Going first also gives the buttons the row the user means
        // by "Selesai": by the time the message is built the recurring row has
        // already moved to next year's occurrence.
        const occurrenceId = await this.recordDelivery(
          items,
          item,
          user.timezone,
          now,
        );

        if (gate === 'pause-now') {
          await this.delivery.deliver(user, {
            text: copy.paused(this.inactivity.days, persona),
            proactiveKind: 'due',
            idempotencyKey: `paused:${user.id}:${fireAt.toISOString()}`,
          });
          await this.inactivity.pause(user.id, now);
          this.logger.log(
            `Paused reminders for ${user.id} after ${this.inactivity.days} days without an inbound message`,
          );
        } else if (gate === 'send') {
          await this.delivery.deliver(user, {
            text: copy.due(
              item.title,
              persona,
              toShortClock(fireAt, user.timezone, user.locale),
            ),
            buttons: copy.buttons(occurrenceId),
            proactiveKind: 'due',
            // Keyed on the recurring row, which a retry still finds: the
            // occurrence row is rolled back and recreated with a new id.
            idempotencyKey: `due:${item.id}:${fireAt.toISOString()}`,
          });
        }
      },
    );
  }

  /**
   * F03 §4.3: the next occurrence is scheduled once this one has been
   * delivered, not all of them up front.
   *
   * The occurrence just fired stays behind as its own item so the user still
   * has something to tick off, and the recurring row moves on. Without this a
   * recurring reminder that nobody presses "Selesai" on would fire once and
   * then go quiet for ever.
   *
   * Returns the id of the row that now stands for the occurrence that fired —
   * the one the message's buttons act on.
   */
  private async recordDelivery(
    items: ItemsRepository,
    item: Item,
    timeZone: string,
    now: Date,
  ): Promise<string> {
    const from = item.dueAt ?? now;
    const next = item.recurrence
      ? nextOccurrence(
          item.recurrence,
          from,
          new Date(Math.max(from.getTime(), now.getTime())),
          timeZone,
        )
      : null;

    if (!next || (item.recurrenceUntil && next > item.recurrenceUntil)) {
      await items.update(item.userId, { id: item.id }, { notifiedAt: now });
      return item.id;
    }

    const occurrence = await items.create(item.userId, {
      kind: item.kind,
      title: item.title,
      body: item.body,
      dueAt: item.dueAt,
      priority: item.priority,
      tags: item.tags,
      sourceMessageId: item.sourceMessageId,
      notifiedAt: now,
      createdBy: 'system',
    });

    await items.update(
      item.userId,
      { id: item.id },
      { dueAt: next, notifiedAt: null, snoozedUntil: null, status: 'active' },
    );

    return occurrence.id;
  }

  /** One message for everything missed while the worker was down (F03 §5). */
  private async digest(userId: string, now = new Date()): Promise<void> {
    const candidates = await this.items.dueReminders(userId, now);
    if (candidates.length === 0) return;

    const user = await this.users.findById(userId);
    if (!user) return;
    if (user.remindersPausedAt) return;
    const persona = (await this.preferences.find(user.id))?.persona ?? 'ramah';
    const copy = reminderCopy(user.locale);

    const delivered = await this.items.withLockedItems(
      userId,
      candidates.map((item) => item.id),
      async (locked, items) => {
        // Recheck after obtaining the locks: a due job may have delivered or
        // rescheduled one of these while this digest was waiting.
        const overdue = locked
          .filter((item) => {
            const fireAt = pendingFireAt(item);
            return fireAt && fireAt <= now;
          })
          .sort(
            (a, b) =>
              pendingFireAt(a)!.getTime() - pendingFireAt(b)!.getTime() ||
              a.id.localeCompare(b.id),
          );
        if (overdue.length === 0) return [];

        // Same occurrences, same key even if retry crosses a minute boundary.
        const batch = createHash('sha256')
          .update(
            JSON.stringify(
              overdue.map((item) => [
                item.id,
                pendingFireAt(item)!.toISOString(),
              ]),
            ),
          )
          .digest('hex');
        await this.delivery.deliver(user, {
          text: copy.missedDigest(
            overdue.map((item) => item.title),
            persona,
          ),
          proactiveKind: 'due',
          idempotencyKey: `digest:${userId}:${batch}`,
        });

        for (const item of overdue) {
          await this.recordDelivery(items, item, user.timezone, now);
        }
        return overdue.map((item) => item.id);
      },
    );

    for (const id of delivered) {
      const current = await this.items.findOne(userId, { id });
      if (current) await this.scheduler.sync(current, user.timezone, now);
    }
    if (delivered.length > 0) {
      this.logger.log(
        `Sent a digest of ${delivered.length} missed reminders to ${userId}`,
      );
    }
  }
}

function pendingFireAt(item: Item): Date | null {
  if (
    item.kind !== 'reminder' ||
    item.deletedAt ||
    item.notifiedAt ||
    (item.status !== 'active' && item.status !== 'snoozed')
  )
    return null;
  return item.status === 'snoozed' ? item.snoozedUntil : item.dueAt;
}

function pendingLeadAt(
  item: Item,
  scheduledAt: string,
  timeZone: string,
): Date | null {
  if (item.kind === 'reminder') return pendingFireAt(item);
  if (
    item.kind !== 'event' ||
    item.deletedAt ||
    (item.status !== 'active' && item.status !== 'in_progress')
  ) {
    return null;
  }
  if (!item.dueAt) return null;
  if (!item.recurrence) return item.dueAt;

  const candidate = new Date(scheduledAt);
  if (Number.isNaN(candidate.getTime())) return null;
  const occurrence = firstOccurrence(
    item.recurrence,
    item.dueAt,
    candidate,
    timeZone,
  );
  if (
    !occurrence ||
    occurrence.getTime() !== candidate.getTime() ||
    (item.recurrenceUntil && occurrence > item.recurrenceUntil)
  ) {
    return null;
  }
  return occurrence;
}

function nextEventLead(
  item: Item,
  after: string,
  timeZone: string,
  now: Date,
): Date | null {
  if (item.kind !== 'event' || !item.recurrence || !item.dueAt) return null;
  const previous = new Date(after);
  if (Number.isNaN(previous.getTime())) return null;
  const earliest = new Date(
    Math.max(
      previous.getTime(),
      now.getTime() + (item.leadMinutes ?? 0) * 60_000,
    ),
  );
  const next = nextOccurrence(item.recurrence, item.dueAt, earliest, timeZone);
  if (!next || (item.recurrenceUntil && next > item.recurrenceUntil))
    return null;
  return next;
}
