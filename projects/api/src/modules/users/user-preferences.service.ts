import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import { apiErrors } from '../../common/copy/api-errors.copy.js';
import {
  ChannelLink,
  Item,
  User,
  UserPreference,
} from '../../database/entities/index.js';
import { inTransaction } from '../../database/transaction-context.js';
import { AuditLogService } from '../audit/audit-log.service.js';
import { offsetMinutes, toOffsetIso } from '../agent/local-time.js';
import { ReminderSchedulerService } from '../reminders/reminder-scheduler.service.js';
import type {
  UpdateUserPreferencesDto,
  UserPreferencesDto,
} from './dto/user-preferences.dto.js';

import { canUseWhatsApp } from './plan.js';

const DEFAULT_PERSONA = 'ramah' as const;

@Injectable()
export class UserPreferencesService {
  constructor(
    private readonly source: DataSource,
    private readonly reminders: ReminderSchedulerService,
    private readonly audit: AuditLogService,
  ) {}

  async get(user: User): Promise<UserPreferencesDto> {
    const preference = await this.source
      .getRepository(UserPreference)
      .findOneBy({ userId: user.id });

    return present(user, preference);
  }

  async update(
    actor: User,
    patch: UpdateUserPreferencesDto,
  ): Promise<UserPreferencesDto> {
    const errors = apiErrors(actor.locale);
    if (patch.timezone !== undefined && !isTimeZone(patch.timezone)) {
      throw new BadRequestException(errors.invalidTimezone);
    }

    const { result, changes } = await inTransaction(
      this.source,
      async (manager) => {
        const users = manager.getRepository(User);
        const preferences = manager.getRepository(UserPreference);
        const current = await users.findOneOrFail({
          where: { id: actor.id },
          lock: { mode: 'pessimistic_write' },
        });
        const preference = await preferences.findOneBy({ userId: actor.id });
        const before = present(current, preference);
        if (patch.primaryChannel === 'whatsapp' && !canUseWhatsApp(current)) {
          throw new ForbiddenException(errors.whatsappNeedsPro);
        }

        if (
          patch.primaryChannel !== undefined &&
          patch.primaryChannel !== current.primaryChannel
        ) {
          const linked = await manager.getRepository(ChannelLink).existsBy({
            userId: actor.id,
            channel: patch.primaryChannel,
            isActive: true,
          });
          if (!linked) {
            throw new BadRequestException(errors.primaryChannelNotLinked);
          }
        }

        if (patch.timezone && patch.timezone !== current.timezone) {
          const items = manager.getRepository(Item);
          const active = await items.find({
            where: {
              userId: actor.id,
              kind: 'reminder',
              status: In(['active', 'snoozed']),
            },
          });

          for (const reminder of active) {
            reminder.dueAt = moveWallTime(
              reminder.dueAt,
              current.timezone,
              patch.timezone,
            );
            reminder.snoozedUntil = moveWallTime(
              reminder.snoozedUntil,
              current.timezone,
              patch.timezone,
            );
            reminder.recurrenceUntil = moveWallTime(
              reminder.recurrenceUntil,
              current.timezone,
              patch.timezone,
            );
            await items.save(reminder);
            await this.reminders.sync(reminder, patch.timezone);
          }
        }

        if (patch.timezone !== undefined) current.timezone = patch.timezone;
        if (patch.locale !== undefined) current.locale = patch.locale;
        if (patch.primaryChannel !== undefined) {
          current.primaryChannel = patch.primaryChannel;
        }
        await users.save(current);

        let savedPreference = preference;
        if (patch.persona !== undefined) {
          savedPreference = await preferences.save(
            preferences.create({
              ...preference,
              userId: actor.id,
              persona: patch.persona,
            }),
          );
        }

        const result = present(current, savedPreference);
        return { result, changes: changedFields(before, result) };
      },
    );

    if (Object.keys(changes).length > 0) {
      await this.audit.record({
        userId: actor.id,
        actor: 'user',
        action: 'preference_change',
        target: 'user_preferences',
        metadata: { changes },
      });
    }

    return result;
  }
}

function present(
  user: User,
  preference: UserPreference | null,
): UserPreferencesDto {
  return {
    persona: preference?.persona ?? DEFAULT_PERSONA,
    timezone: user.timezone,
    locale: user.locale as UserPreferencesDto['locale'],
    primaryChannel: user.primaryChannel,
  };
}

function changedFields(
  before: UserPreferencesDto,
  after: UserPreferencesDto,
): Record<string, { from: string; to: string }> {
  return Object.fromEntries(
    (Object.keys(before) as (keyof UserPreferencesDto)[])
      .filter((key) => before[key] !== after[key])
      .map((key) => [key, { from: before[key], to: after[key] }]),
  );
}

function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value }).format();
    return true;
  } catch {
    return false;
  }
}

/** Keeps the calendar date and clock time while changing their IANA zone. */
export function moveWallTime(
  value: Date | null,
  fromZone: string,
  toZone: string,
): Date | null {
  if (!value || fromZone === toZone) return value;

  const wall = toOffsetIso(value, fromZone).slice(0, 19);
  const milliseconds = String(value.getUTCMilliseconds()).padStart(3, '0');
  const asUtc = new Date(`${wall}.${milliseconds}Z`);
  let offset = offsetMinutes(asUtc, toZone);
  let result = new Date(asUtc.getTime() - offset * 60_000);
  const correctedOffset = offsetMinutes(result, toZone);

  if (correctedOffset !== offset) {
    offset = correctedOffset;
    result = new Date(asUtc.getTime() - offset * 60_000);
  }

  return result;
}
