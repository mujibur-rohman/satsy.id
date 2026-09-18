import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import {
  CalendarConnection,
  CalendarEventLink,
  Item,
  type User,
} from '../../database/entities/index.js';
import { moveWallTime } from '../users/user-preferences.service.js';
import { ReminderSchedulerService } from '../reminders/reminder-scheduler.service.js';
import type { GoogleCalendarEvent } from './google-calendar-oauth.service.js';

@Injectable()
export class CalendarSyncRepository {
  constructor(
    @InjectRepository(Item) private readonly items: Repository<Item>,
    private readonly reminders: ReminderSchedulerService,
  ) {}

  async applyGoogleEvents(
    user: User,
    connection: CalendarConnection,
    events: GoogleCalendarEvent[],
  ): Promise<{ created: number; updated: number; removed: number }> {
    const result = await this.items.manager.transaction(async (manager) => {
      await manager.getRepository(CalendarConnection).findOneOrFail({
        where: { id: connection.id, userId: user.id },
        lock: { mode: 'pessimistic_write' },
      });
      const items = manager.getRepository(Item);
      const links = manager.getRepository(CalendarEventLink);
      const counts = { created: 0, updated: 0, removed: 0 };
      const changedItemIds = new Set<string>();

      for (const event of events) {
        if (!event.id) continue;
        const link = await links.findOne({
          where: {
            userId: user.id,
            connectionId: connection.id,
            externalEventId: event.id,
          },
        });

        if (event.status === 'cancelled') {
          if (link) {
            if (link.origin === 'satsy') {
              await links.update(link.id, {
                externalEtag: event.etag ?? null,
                externalUpdatedAt: parseOptionalDate(event.updated),
                needsPush: true,
              });
            } else {
              const result = await items.softDelete({
                id: link.itemId,
                userId: user.id,
                deletedAt: IsNull(),
              });
              counts.removed += result.affected ?? 0;
              if (result.affected) changedItemIds.add(link.itemId);
            }
          }
          continue;
        }

        const values = googleEventToItem(event, user.timezone);
        if (!values) continue;

        if (link) {
          if (link.origin === 'satsy') {
            const changedInGoogle = event.etag !== link.externalEtag;
            await links.update(link.id, {
              externalEtag: event.etag ?? null,
              externalUpdatedAt: parseOptionalDate(event.updated),
              needsPush: changedInGoogle,
            });
            continue;
          }
          await items.restore({ id: link.itemId, userId: user.id });
          await items.update({ id: link.itemId, userId: user.id }, values);
          changedItemIds.add(link.itemId);
          await links.update(link.id, {
            externalEtag: event.etag ?? null,
            externalUpdatedAt: parseOptionalDate(event.updated),
          });
          counts.updated += 1;
          continue;
        }

        const item = await items.save(
          items.create({
            userId: user.id,
            kind: 'event',
            status: 'active',
            sortOrder: 0,
            ...values,
            createdBy: 'system',
          }),
        );
        await links.save(
          links.create({
            userId: user.id,
            connectionId: connection.id,
            itemId: item.id,
            externalEventId: event.id,
            externalEtag: event.etag ?? null,
            externalUpdatedAt: parseOptionalDate(event.updated),
            origin: 'google',
          }),
        );
        changedItemIds.add(item.id);
        counts.created += 1;
      }

      return { counts, changedItemIds: [...changedItemIds] };
    });

    for (const itemId of result.changedItemIds) {
      const item = await this.items.findOne({
        where: { id: itemId, userId: user.id },
      });
      if (item) await this.reminders.sync(item, user.timezone);
      else await this.reminders.cancel(itemId);
    }

    return result.counts;
  }
}

export function googleEventToItem(
  event: GoogleCalendarEvent,
  timezone: string,
): Pick<
  Item,
  | 'title'
  | 'body'
  | 'dueAt'
  | 'endsAt'
  | 'allDay'
  | 'recurrence'
  | 'recurrenceUntil'
> | null {
  const allDay = Boolean(event.start?.date);
  const dueAt = googleDate(event.start, timezone);
  const endsAt = googleDate(event.end, timezone);
  if (!dueAt || !endsAt || endsAt <= dueAt) return null;

  const body = [
    event.description?.trim(),
    event.location?.trim() ? `Lokasi: ${event.location.trim()}` : undefined,
  ]
    .filter(Boolean)
    .join('\n\n');

  return {
    title: event.summary?.trim() || '(Tanpa judul)',
    body: body || null,
    dueAt,
    endsAt,
    allDay,
    recurrence: null,
    recurrenceUntil: null,
  };
}

function googleDate(
  value: GoogleCalendarEvent['start'],
  timezone: string,
): Date | null {
  if (value?.dateTime) {
    const parsed = new Date(value.dateTime);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  if (!value?.date) return null;
  const midnightUtc = new Date(`${value.date}T00:00:00.000Z`);
  return moveWallTime(midnightUtc, 'UTC', timezone);
}

function parseOptionalDate(value: string | undefined): Date | null {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}
