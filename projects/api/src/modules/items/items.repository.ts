import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, LessThanOrEqual, Repository } from 'typeorm';
import { Item } from '../../database/entities/index.js';
import { ScopedRepository } from '../../database/scoped.repository.js';

/**
 * Reminders, tasks, notes, events and contacts all live in `items`
 * (03-model-data.md §items), so this one repository serves F03, F04, F05 and
 * the agent tools alike.
 *
 * It adds nothing to ScopedRepository yet on purpose: the point of the class
 * is that `Repository<Item>` is not injectable anywhere else, so no caller can
 * reach an item without naming its owner.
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
   * Reminders that came due and were never delivered, across every account.
   *
   * The one query here that cannot be scoped by owner: after an outage the
   * question is "who is owed a message?", and the answer is the point. It
   * returns owner ids only — nothing about one account's items reaches
   * another's.
   */
  async usersOwedReminders(before: Date): Promise<string[]> {
    const rows = await this.repository.find({
      where: {
        kind: 'reminder',
        status: 'active',
        notifiedAt: IsNull(),
        dueAt: LessThanOrEqual(before),
      },
      select: { userId: true },
    });

    return [...new Set(rows.map((row) => row.userId))];
  }
}
