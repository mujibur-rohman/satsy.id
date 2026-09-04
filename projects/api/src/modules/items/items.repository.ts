import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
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
}
