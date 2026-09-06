import { UsageService } from '../usage/usage.service.js';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import {
  And,
  ArrayOverlap,
  ILike,
  In,
  LessThanOrEqual,
  MoreThanOrEqual,
} from 'typeorm';
import type { FindOptionsWhere } from 'typeorm';
import {
  Item,
  type ItemStatus,
  type User,
} from '../../database/entities/index.js';
import { activeReminderLimit } from '../users/plan.js';
import type { BulkItemsDto, QueryItemsDto } from './dto/query-items.dto.js';
import type { CreateItemDto } from './dto/create-item.dto.js';
import type { SnoozeItemDto, UpdateItemDto } from './dto/update-item.dto.js';
import { AttachmentsRepository } from '../attachments/attachments.repository.js';
import { ItemsRepository } from './items.repository.js';
import { ReminderSchedulerService } from '../reminders/reminder-scheduler.service.js';
import { isValidRecurrence, nextOccurrence } from './recurrence.js';
import { API_ERRORS } from '../../common/copy/api-errors.copy.js';

const DEFAULT_LIMIT = 50;
const OPEN_STATUSES: ItemStatus[] = ['active', 'snoozed'];

/**
 * Every rule about items lives here, and nowhere else.
 *
 * The agent's `create_reminder` tool will call this same service rather than
 * writing to the table itself — otherwise the quota, the recurrence rollover
 * and the ownership check would each need a second implementation, and the
 * second one would fall behind (02-arsitektur-teknis.md §3.5).
 *
 * What is deliberately *not* here: parsing "besok jam 9" into a date, and
 * inferring priority from the user's words. Both are the agent's job (F02,
 * F04 §4.1); by the time a request reaches this service the times are UTC and
 * the priority is a number.
 */
@Injectable()
export class ItemsService {
  constructor(
    private readonly items: ItemsRepository,
    private readonly usage: UsageService,
    private readonly reminders: ReminderSchedulerService,
    private readonly attachments: AttachmentsRepository,
  ) {}

  async create(user: User, dto: CreateItemDto): Promise<Item> {
    return this.usage.withUser(user.id, async (current) => {
      return this.createCaptured(current, dto);
    });
  }

  private async createCaptured(user: User, dto: CreateItemDto): Promise<Item> {
    const accepted = await this.usage.consumeCapture(user);
    if (!accepted) {
      return this.items.create(user.id, {
        kind: 'note',
        title: dto.title,
        body: dto.body ?? null,
        tags: dto.tags ?? [],
        sourceMessageId: dto.sourceMessageId ?? null,
      });
    }
    const recurrence = this.validateRecurrence(dto.recurrence);
    const dueAt = this.resolveInitialDueAt(dto, recurrence);

    if (dto.kind === 'reminder') {
      await this.assertReminderQuota(user);
    }

    const created = await this.items.create(user.id, {
      kind: dto.kind,
      title: dto.title,
      body: dto.body ?? null,
      dueAt,
      endsAt: dto.endsAt ? new Date(dto.endsAt) : null,
      recurrence,
      recurrenceUntil: dto.recurrenceUntil
        ? new Date(dto.recurrenceUntil)
        : null,
      priority: dto.priority ?? null,
      tags: dto.tags ?? [],
      targetContactId: dto.targetContactId ?? null,
      targetLabel: dto.targetLabel ?? null,
      sourceMessageId: dto.sourceMessageId ?? null,
      confidence: dto.confidence ?? null,
    });

    await this.reminders.sync(created);
    await this.adoptAttachments(created);

    return created;
  }

  /**
   * F02 §9: the photo of a bill stays with the reminder it produced, so
   * opening the item later still shows what it was made from.
   */
  private async adoptAttachments(item: Item): Promise<void> {
    if (!item.sourceMessageId) return;

    await this.attachments.adopt(item.userId, item.sourceMessageId, item.id);
  }

  findOne(userId: string, id: string): Promise<Item> {
    return this.items.findOneOrFail(userId, { id });
  }

  async list(userId: string, query: QueryItemsDto): Promise<[Item[], number]> {
    const limit = query.limit ?? DEFAULT_LIMIT;
    const offset = query.offset ?? 0;

    return this.items.findAndCount(userId, {
      where: this.buildWhere(query),
      // Dated things first, in the order they come due; everything undated
      // after, newest first. That is the order the dashboard's "Today" page
      // and the chat list both want.
      order: { dueAt: { direction: 'ASC', nulls: 'LAST' }, createdAt: 'DESC' },
      take: limit,
      skip: offset,
    });
  }

  async update(userId: string, id: string, dto: UpdateItemDto): Promise<Item> {
    const recurrence = this.validateRecurrence(dto.recurrence);

    await this.items.update(
      userId,
      { id },
      {
        ...(dto.kind !== undefined && { kind: dto.kind }),
        ...(dto.title !== undefined && { title: dto.title }),
        ...(dto.body !== undefined && { body: dto.body }),
        ...(dto.dueAt !== undefined && { dueAt: new Date(dto.dueAt) }),
        ...(dto.endsAt !== undefined && { endsAt: new Date(dto.endsAt) }),
        ...(dto.recurrence !== undefined && { recurrence }),
        ...(dto.recurrenceUntil !== undefined && {
          recurrenceUntil: new Date(dto.recurrenceUntil),
        }),
        ...(dto.priority !== undefined && { priority: dto.priority }),
        ...(dto.tags !== undefined && { tags: dto.tags }),
        ...(dto.targetContactId !== undefined && {
          targetContactId: dto.targetContactId,
        }),
        ...(dto.targetLabel !== undefined && { targetLabel: dto.targetLabel }),
        ...(dto.status !== undefined && { status: dto.status }),
      },
    );

    return this.synced(userId, id);
  }

  /**
   * F03 §7: two devices pressing "done" at once is idempotent — the second
   * one is not an error, it just finds the work already done.
   *
   * A recurring item is rolled forward to its next occurrence rather than
   * closed, and the occurrence that was completed is kept as its own finished
   * row so the history survives (F03 §5). 03-model-data.md has no occurrences
   * table, and one finished item per completion reads correctly in every list
   * the user already has.
   */
  async complete(userId: string, id: string, now = new Date()): Promise<Item> {
    const item = await this.findOne(userId, id);

    if (item.status === 'done') {
      return item;
    }

    if (!item.recurrence) {
      await this.items.update(
        userId,
        { id },
        { status: 'done', completedAt: now },
      );

      return this.synced(userId, id);
    }

    const from = item.dueAt ?? now;
    const next = nextOccurrence(item.recurrence, from, from);
    const exhausted =
      !next || (item.recurrenceUntil && next > item.recurrenceUntil);

    await this.items.create(userId, {
      kind: item.kind,
      title: item.title,
      body: item.body,
      dueAt: item.dueAt,
      priority: item.priority,
      tags: item.tags,
      targetContactId: item.targetContactId,
      targetLabel: item.targetLabel,
      sourceMessageId: item.sourceMessageId,
      status: 'done',
      completedAt: now,
      createdBy: 'system',
    });

    await this.items.update(
      userId,
      { id },
      exhausted
        ? { status: 'done', completedAt: now }
        : // A rolled-forward occurrence is owed its own message.
          {
            dueAt: next,
            status: 'active',
            snoozedUntil: null,
            nudgeCount: 0,
            notifiedAt: null,
          },
    );

    return this.synced(userId, id);
  }

  /** F03 §4.2: the same row comes back later. No new item is created. */
  async snooze(
    userId: string,
    id: string,
    dto: SnoozeItemDto,
    now = new Date(),
  ): Promise<Item> {
    const until = new Date(dto.until);

    if (until <= now) {
      throw new BadRequestException(API_ERRORS.snoozeIntoThePast);
    }

    // F03 §4.2: the same row fires again later, so the job moves with it and
    // `notifiedAt` is cleared — the reminder is owed a message once more.
    await this.items.update(
      userId,
      { id },
      { status: 'snoozed', snoozedUntil: until, notifiedAt: null },
    );

    return this.synced(userId, id);
  }

  /** Soft delete. 03-model-data.md makes `deleted_at` the only undo a chat user has. */
  async remove(userId: string, id: string): Promise<void> {
    await this.items.softDelete(userId, { id });
    // F03 §7: deleting an item cancels the job, or a deleted reminder still fires.
    await this.reminders.cancel(id);
  }

  async restore(userId: string, id: string): Promise<void> {
    await this.items.restore(userId, { id });
    await this.synced(userId, id);
  }

  /**
   * Re-reads the row and points the queue at whatever it now says. Deriving
   * the schedule from the stored item rather than from the change that caused
   * it means there is one rule instead of one per call site.
   */
  private async synced(userId: string, id: string): Promise<Item> {
    const item = await this.findOne(userId, id);
    await this.reminders.sync(item);

    return item;
  }

  /**
   * The dashboard's reason to exist (F10 §5): clearing forty tasks through
   * chat is painful, through a checkbox list it is five minutes.
   *
   * Ids that are not the caller's are skipped rather than failing the batch —
   * one stale id from a list rendered a minute ago should not lose the other
   * thirty-nine edits.
   */
  async bulk(
    userId: string,
    dto: BulkItemsDto,
    now = new Date(),
  ): Promise<{ affected: number }> {
    if (dto.action === 'priority' && dto.priority === undefined) {
      throw new BadRequestException(API_ERRORS.bulkPriorityMissing);
    }

    const owned = await this.items.find(userId, {
      where: { id: In(dto.ids) },
      select: { id: true },
    });
    let affected = 0;

    for (const { id } of owned) {
      if (dto.action === 'complete') {
        await this.complete(userId, id, now);
      } else if (dto.action === 'delete') {
        await this.remove(userId, id);
      } else {
        await this.items.update(userId, { id }, { priority: dto.priority });
      }

      affected += 1;
    }

    return { affected };
  }

  private buildWhere(query: QueryItemsDto): FindOptionsWhere<Item> {
    const where: FindOptionsWhere<Item> = {
      status: In(query.status ?? OPEN_STATUSES),
    };

    if (query.kind?.length) {
      where.kind = In(query.kind);
    }

    if (query.tags?.length) {
      where.tags = ArrayOverlap(query.tags);
    }

    if (query.dueAfter && query.dueBefore) {
      where.dueAt = And(
        MoreThanOrEqual(new Date(query.dueAfter)),
        LessThanOrEqual(new Date(query.dueBefore)),
      );
    } else if (query.dueAfter) {
      where.dueAt = MoreThanOrEqual(new Date(query.dueAfter));
    } else if (query.dueBefore) {
      where.dueAt = LessThanOrEqual(new Date(query.dueBefore));
    }

    if (query.q) {
      where.title = ILike(`%${query.q}%`);
    }

    return where;
  }

  private validateRecurrence(recurrence: string | undefined): string | null {
    if (!recurrence) {
      return null;
    }

    if (!isValidRecurrence(recurrence)) {
      throw new BadRequestException(API_ERRORS.invalidRecurrence);
    }

    return recurrence;
  }

  /**
   * F03 §7: a reminder for a moment that has already passed is refused, and a
   * recurring one is moved to its next occurrence instead. Silently keeping a
   * due date in the past would create a reminder that can never fire.
   */
  private resolveInitialDueAt(
    dto: CreateItemDto,
    recurrence: string | null,
    now = new Date(),
  ): Date | null {
    if (!dto.dueAt) {
      return null;
    }

    const dueAt = new Date(dto.dueAt);

    if (dto.kind !== 'reminder' || dueAt > now) {
      return dueAt;
    }

    if (!recurrence) {
      throw new BadRequestException(API_ERRORS.dueTimeAlreadyPassed);
    }

    const next = nextOccurrence(recurrence, dueAt, now);

    if (!next) {
      throw new BadRequestException(API_ERRORS.recurrenceExhausted);
    }

    return next;
  }

  private async assertReminderQuota(user: User): Promise<void> {
    const limit = activeReminderLimit(user);

    if (limit === null) {
      return;
    }

    const active = await this.items.count(user.id, {
      kind: 'reminder',
      status: In(OPEN_STATUSES),
    });

    if (active >= limit) {
      throw new ForbiddenException(API_ERRORS.freeReminderLimit(limit));
    }
  }
}
