import { Injectable } from '@nestjs/common';
import type {
  CalendarConnection,
  Item,
  User,
} from '../../database/entities/index.js';
import { CalendarOutboundRepository } from './calendar-outbound.repository.js';
import {
  GOOGLE_CALENDAR_WRITE_SCOPE,
  type GoogleCalendarEvent,
  type GoogleCalendarEventInput,
  GoogleCalendarOAuthService,
} from './google-calendar-oauth.service.js';
import { CalendarTokenService } from './calendar-token.service.js';

@Injectable()
export class CalendarOutboundService {
  constructor(
    private readonly repository: CalendarOutboundRepository,
    private readonly google: GoogleCalendarOAuthService,
    private readonly tokens: CalendarTokenService,
  ) {}

  async push(
    user: User,
    connection: CalendarConnection,
  ): Promise<{ created: number; updated: number; removed: number }> {
    if (!connection.grantedScopes.includes(GOOGLE_CALENDAR_WRITE_SCOPE)) {
      return { created: 0, updated: 0, removed: 0 };
    }
    const refreshToken = this.tokens.decrypt(connection.encryptedRefreshToken);
    const counts = { created: 0, updated: 0, removed: 0 };
    const earliest = new Date(Date.now() - 7 * 86_400_000);

    for (const item of await this.repository.pendingNew(
      user.id,
      connection.id,
      earliest,
    )) {
      const eventId = googleEventId(item.id);
      let event: GoogleCalendarEvent;
      try {
        event = await this.google.insertEvent(
          refreshToken,
          connection.calendarId,
          toGoogleEvent(item, user.timezone, eventId),
        );
      } catch (error) {
        if (googleStatus(error) !== 409) throw error;
        event = await this.google.getEvent(
          refreshToken,
          connection.calendarId,
          eventId,
        );
        if (event.status === 'cancelled') {
          event = await this.google.insertEvent(
            refreshToken,
            connection.calendarId,
            toGoogleEvent(item, user.timezone),
          );
        }
      }
      await this.repository.linkCreated(
        user.id,
        connection.id,
        item.id,
        event.id ?? eventId,
        event.etag ?? null,
        parseOptionalDate(event.updated),
      );
      counts.created += 1;
    }

    for (const link of await this.repository.pendingLinked(
      user.id,
      connection.id,
    )) {
      const item = link.item;
      if (!item) continue;
      if (
        item.kind !== 'event' ||
        item.deletedAt ||
        item.status === 'cancelled' ||
        item.status === 'archived'
      ) {
        try {
          await this.google.deleteEvent(
            refreshToken,
            connection.calendarId,
            link.externalEventId,
          );
        } catch (error) {
          if (googleStatus(error) !== 404 && googleStatus(error) !== 410) {
            throw error;
          }
        }
        await this.repository.removeLink(link.id);
        counts.removed += 1;
        continue;
      }

      let event: GoogleCalendarEvent;
      try {
        event = await this.google.updateEvent(
          refreshToken,
          connection.calendarId,
          link.externalEventId,
          toGoogleEvent(item, user.timezone),
          link.externalEtag,
        );
      } catch (error) {
        const status = googleStatus(error);
        if (status === 404 || status === 410) {
          event = await this.google.insertEvent(
            refreshToken,
            connection.calendarId,
            toGoogleEvent(item, user.timezone),
          );
        } else if (status === 412) {
          const latest = await this.google.getEvent(
            refreshToken,
            connection.calendarId,
            link.externalEventId,
          );
          event =
            latest.status === 'cancelled'
              ? await this.google.insertEvent(
                  refreshToken,
                  connection.calendarId,
                  toGoogleEvent(item, user.timezone),
                )
              : await this.google.updateEvent(
                  refreshToken,
                  connection.calendarId,
                  link.externalEventId,
                  toGoogleEvent(item, user.timezone),
                  latest.etag,
                );
        } else {
          throw error;
        }
      }
      if (event.id && event.id !== link.externalEventId) {
        await this.repository.linkCreated(
          user.id,
          connection.id,
          item.id,
          event.id,
          event.etag ?? null,
          parseOptionalDate(event.updated),
        );
      } else {
        await this.repository.markPushed(
          link.id,
          event.etag ?? null,
          parseOptionalDate(event.updated),
        );
      }
      counts.updated += 1;
    }

    return counts;
  }
}

export function toGoogleEvent(
  item: Item,
  timezone: string,
  id?: string,
): GoogleCalendarEventInput {
  if (!item.dueAt || !item.endsAt) {
    throw new Error('EVENT_SCHEDULE_MISSING');
  }
  return {
    ...(id ? { id } : {}),
    summary: item.title,
    description: item.body ?? undefined,
    start: item.allDay
      ? { date: localDate(item.dueAt, timezone) }
      : { dateTime: item.dueAt.toISOString(), timeZone: timezone },
    end: item.allDay
      ? { date: localDate(item.endsAt, timezone) }
      : { dateTime: item.endsAt.toISOString(), timeZone: timezone },
    recurrence: item.recurrence ? [`RRULE:${item.recurrence}`] : undefined,
    extendedProperties: { private: { satsyItemId: item.id } },
  };
}

function googleEventId(itemId: string): string {
  return itemId.replaceAll('-', '').toLowerCase();
}

function localDate(date: Date, timezone: string): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((value) => value.type === type)?.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

function parseOptionalDate(value: string | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function googleStatus(error: unknown): number | undefined {
  if (!error || typeof error !== 'object' || !('response' in error)) {
    return undefined;
  }
  const response = error.response;
  if (!response || typeof response !== 'object' || !('status' in response)) {
    return undefined;
  }
  return typeof response.status === 'number' ? response.status : undefined;
}
