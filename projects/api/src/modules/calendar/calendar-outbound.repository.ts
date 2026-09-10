import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CalendarEventLink, Item } from '../../database/entities/index.js';

@Injectable()
export class CalendarOutboundRepository {
  constructor(
    @InjectRepository(Item) private readonly items: Repository<Item>,
    @InjectRepository(CalendarEventLink)
    private readonly links: Repository<CalendarEventLink>,
  ) {}

  pendingNew(
    userId: string,
    connectionId: string,
    earliest: Date,
  ): Promise<Item[]> {
    return this.items
      .createQueryBuilder('item')
      .leftJoin(
        CalendarEventLink,
        'calendar_link',
        'calendar_link.item_id = item.id AND calendar_link.connection_id = :connectionId',
        { connectionId },
      )
      .where('item.user_id = :userId', { userId })
      .andWhere("item.kind = 'event'")
      .andWhere("item.created_by IN ('ai', 'user')")
      .andWhere("item.status IN ('active', 'in_progress', 'snoozed')")
      .andWhere('item.deleted_at IS NULL')
      .andWhere('item.due_at >= :earliest', { earliest })
      .andWhere('calendar_link.id IS NULL')
      .orderBy('item.due_at', 'ASC')
      .limit(100)
      .getMany();
  }

  pendingLinked(
    userId: string,
    connectionId: string,
  ): Promise<CalendarEventLink[]> {
    return this.links
      .createQueryBuilder('link')
      .withDeleted()
      .innerJoinAndSelect('link.item', 'item')
      .where('link.user_id = :userId', { userId })
      .andWhere('link.connection_id = :connectionId', { connectionId })
      .andWhere("link.origin = 'satsy'")
      .andWhere(
        '(link.needs_push = true OR item.deleted_at IS NOT NULL OR item.updated_at > link.updated_at)',
      )
      .orderBy('item.updated_at', 'ASC')
      .limit(100)
      .getMany();
  }

  async linkCreated(
    userId: string,
    connectionId: string,
    itemId: string,
    externalEventId: string,
    etag: string | null,
    externalUpdatedAt: Date | null,
  ): Promise<void> {
    await this.links.upsert(
      {
        userId,
        connectionId,
        itemId,
        externalEventId,
        externalEtag: etag,
        externalUpdatedAt,
        origin: 'satsy',
        needsPush: false,
      },
      { conflictPaths: ['itemId'] },
    );
  }

  async markPushed(
    id: string,
    etag: string | null,
    externalUpdatedAt: Date | null,
  ): Promise<void> {
    await this.links.update(id, {
      externalEtag: etag,
      externalUpdatedAt,
      needsPush: false,
    });
  }

  async removeLink(id: string): Promise<void> {
    await this.links.delete(id);
  }
}
