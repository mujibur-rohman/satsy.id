import { BadRequestException, Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import {
  And,
  ArrayOverlap,
  ILike,
  In,
  LessThan,
  LessThanOrEqual,
  MoreThan,
  MoreThanOrEqual,
} from 'typeorm';
import type { FindOptionsWhere } from 'typeorm';
import {
  Item,
  type ItemStatus,
  type User,
} from '../../database/entities/index.js';
import type {
  BulkItemsDto,
  QueryItemsDto,
  QueryItemTagsDto,
  ReorderTasksDto,
} from './dto/query-items.dto.js';
import type { CreateItemDto } from './dto/create-item.dto.js';
import type { SnoozeItemDto, UpdateItemDto } from './dto/update-item.dto.js';
import { AttachmentsRepository } from '../attachments/attachments.repository.js';
import { ItemsRepository } from './items.repository.js';
import type { ItemNavigationCounts } from './items.repository.js';
import { ReminderSchedulerService } from '../reminders/reminder-scheduler.service.js';
import {
  firstOccurrence,
  isValidRecurrence,
  nextOccurrence,
} from './recurrence.js';
import { API_ERRORS } from '../../common/copy/api-errors.copy.js';
import { CalendarQueue } from '../calendar/calendar-queue.service.js';

const DEFAULT_LIMIT = 50;
const OPEN_STATUSES: ItemStatus[] = ['active', 'in_progress', 'snoozed'];

function itemActionKey(value: {
  kind: string;
  title: string;
  dueAt: Date | null;
  endsAt: Date | null;
  allDay: boolean;
  recurrence: string | null;
}): string {
  const canonical = JSON.stringify({
    kind: value.kind,
    title: value.title.trim().replace(/\s+/g, ' ').toLocaleLowerCase('id-ID'),
    dueAt: value.dueAt?.toISOString() ?? null,
    endsAt: value.endsAt?.toISOString() ?? null,
    allDay: value.allDay,
    recurrence: value.recurrence,
  });
  return createHash('sha256').update(canonical).digest('hex');
}

/**
 * Every rule about items lives here, and nowhere else.
 *
 * The agent's `create_reminder` tool will call this same service rather than
 * writing to the table itself — otherwise the validation, the recurrence rollover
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
    private readonly reminders: ReminderSchedulerService,
    private readonly attachments: AttachmentsRepository,
    private readonly calendarQueue: CalendarQueue,
  ) {}

  async create(user: User, dto: CreateItemDto): Promise<Item> {
    return (await this.createInternal(user, dto, false)).item;
  }

  /** Prevents a duplicated classifier action or turn replay from writing twice. */
  async createIdempotent(
    user: User,
    dto: CreateItemDto,
  ): Promise<{ item: Item; created: boolean }> {
    return this.createInternal(user, dto, true);
  }

  private async createInternal(
    user: User,
    dto: CreateItemDto,
    idempotent: boolean,
  ): Promise<{ item: Item; created: boolean }> {
    const recurrence = this.validateRecurrence(dto.recurrence);
    const dueAt = this.resolveDueAt(
      dto.dueAt ?? null,
      recurrence,
      dto.kind === 'reminder',
      dto.recurrenceUntil ?? null,
      user.timezone,
    );
    const endsAt = this.parseDate(dto.endsAt);
    this.validateEventSchedule(dto.kind, dueAt, endsAt);
    const sourceActionKey = idempotent && dto.sourceMessageId
      ? itemActionKey({
          kind: dto.kind,
          title: dto.title,
          dueAt,
          endsAt,
          allDay: dto.allDay ?? false,
          recurrence,
        })
      : null;

    if (dto.sourceMessageId && sourceActionKey) {
      const existing = await this.items.findOne(user.id, {
        sourceMessageId: dto.sourceMessageId,
        sourceActionKey,
      });
      if (existing) return { item: existing, created: false };
    }

    const created = await this.items.create(user.id, {
      kind: dto.kind,
      sortOrder: dto.sortOrder ?? 0,
      title: dto.title,
      body: dto.body ?? null,
      dueAt,
      endsAt,
      allDay: dto.allDay ?? false,
      recurrence,
      recurrenceUntil: this.parseDate(dto.recurrenceUntil),
      leadMinutes: this.parseLeadMinutes(dto.leadMinutes) ?? null,
      priority: dto.priority ?? null,
      tags: dto.tags ?? [],
      sourceMessageId: dto.sourceMessageId ?? null,
      sourceActionKey,
      confidence: dto.confidence ?? null,
    });

    await this.reminders.sync(created, user.timezone);
    await this.adoptAttachments(created);
    this.queueCalendarSync(created);

    return { item: created, created: true };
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

  findScheduleConflicts(
    userId: string,
    startsAt: Date,
    endsAt: Date,
    excludeId?: string,
  ): Promise<Item[]> {
    this.validateEventSchedule('event', startsAt, endsAt);
    return this.items.scheduleConflicts(userId, startsAt, endsAt, excludeId);
  }

  conflictsFor(userId: string, item: Item): Promise<Item[]> {
    if (item.kind !== 'event' || !item.dueAt || !item.endsAt) {
      return Promise.resolve([]);
    }
    return this.findScheduleConflicts(userId, item.dueAt, item.endsAt, item.id);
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

  navigationCounts(user: User): Promise<ItemNavigationCounts> {
    return this.items.navigationCounts(user.id, user.timezone);
  }

  /**
   * Every tag the account actually uses, most used first.
   *
   * Postgres does the unnesting so only one short column crosses the wire;
   * the counting is done here because grouping a set-returning select would
   * need a wrapper query for no gain at this size.
   */
  async tags(
    userId: string,
    query: QueryItemTagsDto,
  ): Promise<{ tag: string; count: number }[]> {
    const builder = this.items
      .scopedQueryBuilder(userId, 'item')
      .select('unnest(item.tags)', 'tag')
      .andWhere('item.status IN (:...statuses)', {
        statuses: query.status ?? OPEN_STATUSES,
      });

    if (query.kind?.length) {
      builder.andWhere('item.kind IN (:...kinds)', { kinds: query.kind });
    }

    const rows = await builder.getRawMany<{ tag: string }>();
    const counts = new Map<string, number>();

    for (const { tag } of rows) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }

    return [...counts]
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
  }

  async update(user: User, id: string, dto: UpdateItemDto): Promise<Item> {
    const userId = user.id;
    // Due date, rule and end date decide one thing between them, so a change
    // to any of the three is re-resolved against the other two as they will
    // stand after the update — otherwise switching "besok jam 9" to weekly
    // would leave the reminder on whatever day it was written.
    const touchesSchedule =
      dto.dueAt !== undefined ||
      dto.endsAt !== undefined ||
      dto.allDay !== undefined ||
      dto.kind !== undefined ||
      dto.recurrence !== undefined ||
      dto.recurrenceUntil !== undefined;
    const current =
      touchesSchedule || dto.status !== undefined
        ? await this.findOne(userId, id)
        : null;
    const recurrence =
      dto.recurrence !== undefined
        ? this.validateRecurrence(dto.recurrence)
        : (current?.recurrence ?? null);
    // A new schedule supersedes snoozing and is owed its own notification.
    let reschedule = false;
    let dueAt: Date | null | undefined;

    if (current) {
      const open = current.status === 'active' || current.status === 'snoozed';
      dueAt = this.resolveDueAt(
        dto.dueAt !== undefined ? dto.dueAt : current.dueAt,
        recurrence,
        // Only a time the caller chose, or one a rule will move anyway, has to
        // land in the future: dropping the repetition from an overdue reminder
        // must not turn into a demand to pick a new time first.
        (dto.kind ?? current.kind) === 'reminder' &&
          open &&
          (dto.dueAt !== undefined || recurrence !== null),
        dto.recurrenceUntil !== undefined
          ? dto.recurrenceUntil
          : current.recurrenceUntil,
        user.timezone,
      );
      reschedule =
        (dto.kind ?? current.kind) === 'reminder' &&
        open &&
        (dto.dueAt !== undefined ||
          (dueAt?.getTime() ?? null) !== (current.dueAt?.getTime() ?? null));

      this.validateEventSchedule(
        dto.kind ?? current.kind,
        dueAt ?? current.dueAt,
        dto.endsAt !== undefined ? this.parseDate(dto.endsAt) : current.endsAt,
      );
    }

    await this.items.update(
      userId,
      { id },
      {
        ...(dto.kind !== undefined && { kind: dto.kind }),
        ...(dto.sortOrder !== undefined && { sortOrder: dto.sortOrder }),
        ...(dto.title !== undefined && { title: dto.title }),
        ...(dto.body !== undefined && { body: dto.body }),
        ...(dueAt !== undefined && { dueAt }),
        ...(dto.endsAt !== undefined && {
          endsAt: this.parseDate(dto.endsAt),
        }),
        ...(dto.allDay !== undefined && { allDay: dto.allDay }),
        ...(dto.recurrence !== undefined && { recurrence }),
        ...(dto.recurrenceUntil !== undefined && {
          recurrenceUntil: this.parseDate(dto.recurrenceUntil),
        }),
        ...(dto.leadMinutes !== undefined && {
          leadMinutes: this.parseLeadMinutes(dto.leadMinutes) ?? null,
        }),
        ...(dto.priority !== undefined && { priority: dto.priority }),
        ...(dto.tags !== undefined && { tags: dto.tags }),
        ...(reschedule && {
          status: 'active' as const,
          snoozedUntil: null,
          notifiedAt: null,
        }),
        ...(dto.status !== undefined && { status: dto.status }),
        ...(dto.status === 'done' && {
          completedAt:
            current?.status === 'done' ? current.completedAt : new Date(),
        }),
        ...(dto.status !== undefined &&
          dto.status !== 'done' && {
            completedAt: null,
          }),
      },
    );

    const updated = await this.synced(user, id);
    if (current?.kind === 'event' && updated.kind !== 'event') {
      void this.calendarQueue.enqueueSync(userId);
    }
    return updated;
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
  async complete(user: User, id: string, now = new Date()): Promise<Item> {
    const userId = user.id;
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

      return this.synced(user, id);
    }

    const from = item.dueAt ?? now;
    const next = nextOccurrence(item.recurrence, from, from, user.timezone);
    const exhausted =
      !next || (item.recurrenceUntil && next > item.recurrenceUntil);

    await this.items.create(userId, {
      kind: item.kind,
      title: item.title,
      body: item.body,
      dueAt: item.dueAt,
      priority: item.priority,
      tags: item.tags,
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
            notifiedAt: null,
          },
    );

    return this.synced(user, id);
  }

  async reorderTasks(
    userId: string,
    dto: ReorderTasksDto,
  ): Promise<{ affected: number }> {
    try {
      await this.items.reorderTasks(userId, dto.tasks);
    } catch (error) {
      if (error instanceof Error && error.message === 'INVALID_TASK_BOARD') {
        throw new BadRequestException(API_ERRORS.invalidTaskBoard);
      }
      throw error;
    }
    return { affected: dto.tasks.length };
  }

  /** F03 §4.2: the same row comes back later. No new item is created. */
  async snooze(
    user: User,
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
      user.id,
      { id },
      { status: 'snoozed', snoozedUntil: until, notifiedAt: null },
    );

    return this.synced(user, id);
  }

  /** Soft delete. 03-model-data.md makes `deleted_at` the only undo a chat user has. */
  async remove(userId: string, id: string): Promise<void> {
    const item = await this.findOne(userId, id);
    await this.items.softDelete(userId, { id });
    // F03 §7: deleting an item cancels the job, or a deleted reminder still fires.
    await this.reminders.cancel(id);
    this.queueCalendarSync(item);
  }

  async restore(user: User, id: string): Promise<void> {
    await this.items.restore(user.id, { id });
    await this.synced(user, id);
  }

  /**
   * Re-reads the row and points the queue at whatever it now says. Deriving
   * the schedule from the stored item rather than from the change that caused
   * it means there is one rule instead of one per call site.
   */
  private async synced(user: User, id: string): Promise<Item> {
    const item = await this.findOne(user.id, id);
    await this.reminders.sync(item, user.timezone);
    this.queueCalendarSync(item);

    return item;
  }

  private queueCalendarSync(item: Item): void {
    if (item.kind === 'event') {
      void this.calendarQueue.enqueueSync(item.userId);
    }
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
    user: User,
    dto: BulkItemsDto,
    now = new Date(),
  ): Promise<{ affected: number }> {
    if (dto.action === 'priority' && dto.priority === undefined) {
      throw new BadRequestException(API_ERRORS.bulkPriorityMissing);
    }

    const owned = await this.items.find(user.id, {
      where: { id: In(dto.ids) },
      select: { id: true },
    });
    let affected = 0;

    for (const { id } of owned) {
      if (dto.action === 'complete') {
        await this.complete(user, id, now);
      } else if (dto.action === 'delete') {
        await this.remove(user.id, id);
      } else {
        await this.items.update(user.id, { id }, { priority: dto.priority });
      }

      affected += 1;
    }

    return { affected };
  }

  private buildWhere(
    query: QueryItemsDto,
  ): FindOptionsWhere<Item> | FindOptionsWhere<Item>[] {
    const where: FindOptionsWhere<Item> = {
      status: In(query.status ?? OPEN_STATUSES),
    };

    if (query.kind?.length) {
      where.kind = In(query.kind);
    }

    if (query.tags?.length) {
      where.tags = ArrayOverlap(query.tags);
    }

    if (query.completedAfter) {
      where.completedAt = MoreThanOrEqual(new Date(query.completedAfter));
    }

    if (query.overlaps && query.dueAfter && query.dueBefore) {
      return this.withTextSearch(
        this.spanningWindow(
          where,
          new Date(query.dueAfter),
          new Date(query.dueBefore),
        ),
        query.q,
      );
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

    return this.withTextSearch(where, query.q);
  }

  /** A user's identifying detail may live in the title or the item body. */
  private withTextSearch(
    where: FindOptionsWhere<Item> | FindOptionsWhere<Item>[],
    query: string | undefined,
  ): FindOptionsWhere<Item> | FindOptionsWhere<Item>[] {
    if (!query) return where;
    const clauses = Array.isArray(where) ? where : [where];
    return clauses.flatMap((clause) => [
      { ...clause, title: ILike(`%${query}%`) },
      { ...clause, body: ILike(`%${query}%`) },
    ]);
  }

  /**
   * Everything that starts inside the window, plus everything that started
   * earlier and is still running when it opens. The union is what a calendar
   * grid actually asks for, and splitting it in two is what lets an item
   * without an end date answer as a point in time.
   *
   * Intervals are half-open: an event that finishes exactly when the window
   * opens is over, and one that starts exactly when the window closes belongs
   * to the next one. `items.repository.scheduleConflicts` reads them the same
   * way, so a week grid and an overlap warning never disagree.
   */
  private spanningWindow(
    base: FindOptionsWhere<Item>,
    after: Date,
    before: Date,
  ): FindOptionsWhere<Item>[] {
    return [
      { ...base, dueAt: And(MoreThanOrEqual(after), LessThan(before)) },
      { ...base, dueAt: LessThan(after), endsAt: MoreThan(after) },
    ];
  }

  /**
   * Every date this service is handed, parsed in one place.
   *
   * The agent's tools call these methods directly rather than over HTTP, so
   * `@IsDateString()` on the DTO never runs for them: a model that answers
   * `recurrence_until: "none"` used to reach Postgres as `Invalid Date` and
   * abort the whole turn's transaction. Refusing here turns that into a
   * sentence the model can act on.
   */
  private parseDate(value: string | Date | null | undefined): Date | null {
    if (!value) {
      return null;
    }

    const date = value instanceof Date ? value : new Date(value);

    if (Number.isNaN(date.getTime())) {
      throw new BadRequestException(API_ERRORS.invalidDate);
    }

    return date;
  }

  /**
   * Same reason as `parseDate`: the agent's tools reach this service without
   * passing the DTO's validators, and an out-of-range value would surface as a
   * constraint violation rather than as something the model can act on.
   */
  private parseLeadMinutes(
    value: number | null | undefined,
  ): number | null | undefined {
    if (value === undefined || value === null) {
      return value;
    }

    if (!Number.isInteger(value) || value < 0 || value > 10_080) {
      throw new BadRequestException(API_ERRORS.invalidLeadMinutes);
    }

    return value > 0 ? value : null;
  }

  /** Events always describe a real interval. */
  private validateEventSchedule(
    kind: Item['kind'],
    startsAt: Date | null,
    endsAt: Date | null,
  ): void {
    if (kind !== 'event') return;
    if (!startsAt) {
      throw new BadRequestException(API_ERRORS.eventStartRequired);
    }
    if (!endsAt) {
      throw new BadRequestException(API_ERRORS.eventEndRequired);
    }
    if (endsAt <= startsAt) {
      throw new BadRequestException(API_ERRORS.eventEndBeforeStart);
    }
  }

  private validateRecurrence(
    recurrence: string | null | undefined,
  ): string | null {
    if (!recurrence) {
      return null;
    }

    if (!isValidRecurrence(recurrence)) {
      throw new BadRequestException(API_ERRORS.invalidRecurrence);
    }

    return recurrence;
  }

  /**
   * The moment a schedule really starts, from the three fields that decide it.
   *
   * F03 §7, twice over. A reminder for a moment that has already passed is
   * refused, because it could never fire — unless it repeats, in which case it
   * moves to its next occurrence. And a repeating item starts on a date its
   * rule actually produces: "tiap Senin jam 9" written on a Tuesday is next
   * Monday. `dueAt` keeps the clock time either way, so only the date moves.
   */
  private resolveDueAt(
    value: string | Date | null,
    recurrence: string | null,
    mustBeFuture: boolean,
    recurrenceUntil: string | Date | null,
    timeZone: string,
    now = new Date(),
  ): Date | null {
    const dueAt = this.parseDate(value);

    if (!dueAt) {
      return null;
    }

    if (!recurrence) {
      if (mustBeFuture && dueAt <= now) {
        throw new BadRequestException(API_ERRORS.reminderTimeAlreadyPassed);
      }

      return dueAt;
    }

    const from = mustBeFuture && dueAt <= now ? now : dueAt;
    const first = firstOccurrence(recurrence, dueAt, from, timeZone);
    const until = this.parseDate(recurrenceUntil);

    if (!first || (until && first > until)) {
      throw new BadRequestException(API_ERRORS.recurrenceExhausted);
    }

    return first;
  }
}
