import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  In,
  IsNull,
  LessThan,
  LessThanOrEqual,
  MoreThan,
  Not,
  Repository,
} from 'typeorm';
import { Item } from '../../database/entities/index.js';
import type { TaskBoardMoveDto } from './dto/query-items.dto.js';
import { ScopedRepository } from '../../database/scoped.repository.js';

export interface ItemNavigationCounts {
  today: number;
  reminders: number;
  tasks: number;
}

/**
 * Reminders, tasks and events all live in `items`
 * (03-model-data.md §items), so this one repository serves F03, F04, F05 and
 * the agent tools alike.
 *
 * Delivery transactions keep the occurrence history and the next due time
 * together. Callers still use the scoped repository inside the transaction.
 */
@Injectable()
export class ItemsRepository extends ScopedRepository<Item> {
  constructor(@InjectRepository(Item) repository: Repository<Item>) {
    super(repository);
  }

  protected override get resourceLabel(): string {
    return 'Item';
  }

  /**
   * All three sidebar numbers in one round trip. "Today" follows the user's
   * IANA timezone and uses the snoozed time while an item is postponed.
   */
  async navigationCounts(
    userId: string,
    timezone: string,
    now = new Date(),
  ): Promise<ItemNavigationCounts> {
    const effectiveSchedule = `COALESCE(
      CASE WHEN "item"."status" = 'snoozed' THEN "item"."snoozed_until" END,
      "item"."due_at"
    )`;
    const row = await this.scopedQueryBuilder(userId, 'item')
      .select(
        `COUNT(*) FILTER (
          WHERE (${effectiveSchedule} AT TIME ZONE :timezone)::date =
            (CAST(:now AS timestamptz) AT TIME ZONE :timezone)::date
        )`,
        'today',
      )
      .addSelect(`COUNT(*) FILTER (WHERE item.kind = 'reminder')`, 'reminders')
      .addSelect(`COUNT(*) FILTER (WHERE item.kind = 'task')`, 'tasks')
      .andWhere('item.status IN (:...statuses)', {
        statuses: ['active', 'in_progress', 'snoozed'],
      })
      .setParameters({ timezone, now })
      .getRawOne<{ today: string; reminders: string; tasks: string }>();

    return {
      today: Number(row?.today ?? 0),
      reminders: Number(row?.reminders ?? 0),
      tasks: Number(row?.tasks ?? 0),
    };
  }

  async reorderTasks(userId: string, moves: TaskBoardMoveDto[]): Promise<void> {
    if (!moves.length) return;
    await this.repository.manager.transaction(async (manager) => {
      const repository = manager.getRepository(Item);
      const ids = moves.map((move) => move.id);
      if (new Set(ids).size !== ids.length) {
        throw new Error('INVALID_TASK_BOARD');
      }
      const owned = await repository.find({
        where: { id: In(ids), userId, kind: 'task' },
        lock: { mode: 'pessimistic_write' },
      });
      if (owned.length !== ids.length) {
        throw new Error('INVALID_TASK_BOARD');
      }
      const current = new Map(owned.map((item) => [item.id, item]));
      const now = new Date();
      await Promise.all(
        moves.map((move) =>
          repository.update(
            { id: move.id, userId, kind: 'task' },
            {
              status: move.status,
              sortOrder: move.sortOrder,
              completedAt:
                move.status === 'done'
                  ? (current.get(move.id)?.completedAt ?? now)
                  : null,
            },
          ),
        ),
      );
    });
  }

  async withLockedItems<T>(
    userId: string,
    ids: string[],
    work: (items: Item[], repository: ItemsRepository) => Promise<T>,
  ): Promise<T> {
    return this.repository.manager.transaction(async (manager) => {
      const scoped = new ItemsRepository(manager.getRepository(Item));
      // Consistent lock order lets a due job and a digest overlap safely.
      const locked = await scoped.find(userId, {
        where: { id: In(ids) },
        order: { id: 'ASC' },
        lock: { mode: 'pessimistic_write' },
      });
      return work(locked, scoped);
    });
  }

  dueReminders(userId: string, before: Date): Promise<Item[]> {
    return this.find(userId, {
      where: dueReminderCriteria(before),
      order: { dueAt: 'ASC', id: 'ASC' },
    });
  }

  /** Half-open intervals: an event ending exactly when another starts is free. */
  scheduleConflicts(
    userId: string,
    startsAt: Date,
    endsAt: Date,
    excludeId?: string,
  ): Promise<Item[]> {
    return this.find(userId, {
      where: {
        kind: 'event',
        status: In(['active', 'in_progress', 'snoozed']),
        dueAt: LessThan(endsAt),
        endsAt: MoreThan(startsAt),
        ...(excludeId ? { id: Not(excludeId) } : {}),
      },
      order: { dueAt: 'ASC', id: 'ASC' },
      take: 20,
    });
  }

  /**
   * Reminders that came due and were never delivered, across every account.
   *
   * The one query here that cannot be scoped by owner: after an outage the
   * question is "who is owed a message?", and the answer is the point. It
   * returns owner ids only — nothing about one account's items reaches
   * another's.
   */
  async usersOwedReminders(before: Date): Promise<string[]> {
    const rows = await this.repository.find({
      where: dueReminderCriteria(before),
      select: { userId: true },
    });

    return [...new Set(rows.map((row) => row.userId))];
  }

  /**
   * Database-backed recovery for delayed jobs after Redis is flushed.
   * This query is intentionally cross-account: the scheduler needs the owner
   * id in each row to rebuild that owner's stable queue job, and the owner's
   * timezone to walk a recurring event's rule.
   */
  futureScheduleCandidates(after: Date): Promise<Item[]> {
    return this.repository.find({
      relations: { user: true },
      where: [
        {
          kind: 'reminder',
          status: 'active',
          notifiedAt: IsNull(),
          dueAt: MoreThan(after),
        },
        {
          kind: 'reminder',
          status: 'snoozed',
          notifiedAt: IsNull(),
          snoozedUntil: MoreThan(after),
        },
        {
          kind: 'event',
          status: In(['active', 'in_progress']),
          leadMinutes: Not(IsNull()),
        },
      ],
      order: { dueAt: 'ASC', id: 'ASC' },
    });
  }
}

function dueReminderCriteria(before: Date) {
  return [
    {
      kind: 'reminder' as const,
      status: 'active' as const,
      notifiedAt: IsNull(),
      dueAt: LessThanOrEqual(before),
    },
    {
      kind: 'reminder' as const,
      status: 'snoozed' as const,
      notifiedAt: IsNull(),
      snoozedUntil: LessThanOrEqual(before),
    },
  ];
}
