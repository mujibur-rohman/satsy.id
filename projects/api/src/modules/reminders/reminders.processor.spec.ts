import { DelayedError, type Job } from 'bullmq';
import type { Item, User } from '../../database/entities/index.js';
import type { DeliveryService } from '../delivery/delivery.service.js';
import type { ItemsRepository } from '../items/items.repository.js';
import type { UserPreferencesRepository } from '../users/user-preferences.repository.js';
import type { UsersRepository } from '../users/users.repository.js';
import { REMINDER_LEAD_JOB, type ReminderLeadJob } from './reminder-job.js';
import type { ReminderSchedulerService } from './reminder-scheduler.service.js';
import { RemindersProcessor } from './reminders.processor.js';

describe('RemindersProcessor event heads-up', () => {
  it('delivers an event heads-up without reminder action buttons', async () => {
    const item = {
      id: 'event-1',
      userId: 'user-1',
      kind: 'event',
      status: 'active',
      title: 'Meeting Budi',
      dueAt: new Date(Date.now() + 15 * 60 * 1000),
      leadMinutes: 15,
      deletedAt: null,
    } as Item;
    const user = {
      id: 'user-1',
      locale: 'id-ID',
      timezone: 'Asia/Jakarta',
    } as User;
    const deliver = vi.fn().mockResolvedValue(undefined);
    const processor = new RemindersProcessor(
      {
        findOne: vi.fn().mockResolvedValue(item),
      } as unknown as ItemsRepository,
      {
        findById: vi.fn().mockResolvedValue(user),
      } as unknown as UsersRepository,
      {
        find: vi.fn().mockResolvedValue(null),
      } as unknown as UserPreferencesRepository,
      { deliver } as unknown as DeliveryService,
      {} as ReminderSchedulerService,
    );
    const data: ReminderLeadJob = {
      itemId: item.id,
      userId: user.id,
      dueAt: item.dueAt!.toISOString(),
      leadMinutes: 15,
    };

    await processor.process({
      name: REMINDER_LEAD_JOB,
      data,
      opts: { attempts: 3 },
      attemptsMade: 0,
      isActive: vi.fn().mockResolvedValue(true),
      moveToDelayed: vi.fn(),
    } as unknown as Job<ReminderLeadJob>);

    expect(deliver).toHaveBeenCalledWith(
      user,
      expect.objectContaining({
        text: expect.stringContaining('15 menit'),
        buttons: undefined,
        idempotencyKey: `lead:${item.id}:${item.dueAt!.toISOString()}`,
      }),
    );
  });

  it('moves a recurring event lead job to its next occurrence', async () => {
    const dueAt = new Date(Date.now() + 15 * 60 * 1000);
    dueAt.setMilliseconds(0);
    const item = {
      id: 'event-1',
      userId: 'user-1',
      kind: 'event',
      status: 'active',
      title: 'Daily standup',
      dueAt,
      leadMinutes: 15,
      recurrence: 'FREQ=DAILY',
      recurrenceUntil: null,
      deletedAt: null,
    } as Item;
    const user = { id: 'user-1', locale: 'id-ID' } as User;
    const updateData = vi.fn().mockResolvedValue(undefined);
    const moveToDelayed = vi.fn().mockResolvedValue(undefined);
    const processor = new RemindersProcessor(
      {
        findOne: vi.fn().mockResolvedValue(item),
      } as unknown as ItemsRepository,
      {
        findById: vi.fn().mockResolvedValue(user),
      } as unknown as UsersRepository,
      {
        find: vi.fn().mockResolvedValue(null),
      } as unknown as UserPreferencesRepository,
      {
        deliver: vi.fn().mockResolvedValue(undefined),
      } as unknown as DeliveryService,
      {} as ReminderSchedulerService,
    );
    const data: ReminderLeadJob = {
      itemId: item.id,
      userId: user.id,
      dueAt: dueAt.toISOString(),
      leadMinutes: 15,
    };
    const job = {
      name: REMINDER_LEAD_JOB,
      data,
      opts: { attempts: 3 },
      attemptsMade: 0,
      isActive: vi.fn().mockResolvedValue(true),
      updateData,
      moveToDelayed,
    } as unknown as Job<ReminderLeadJob>;

    await expect(processor.process(job, 'worker-token')).rejects.toBeInstanceOf(
      DelayedError,
    );
    expect(updateData).toHaveBeenCalledWith({
      ...data,
      dueAt: new Date(dueAt.getTime() + 24 * 60 * 60 * 1000).toISOString(),
      attemptsPerOccurrence: 3,
      attemptsAtOccurrenceStart: 0,
    });
    expect(moveToDelayed).toHaveBeenCalledWith(
      dueAt.getTime() + 24 * 60 * 60 * 1000 - 15 * 60 * 1000,
      'worker-token',
    );
  });

  it('keeps a future recurring occurrence delayed after a partial queue update', async () => {
    const dueAt = new Date(Date.now() + 60 * 60 * 1000);
    const moveToDelayed = vi.fn().mockResolvedValue(undefined);
    const findOne = vi.fn();
    const deliver = vi.fn();
    const processor = new RemindersProcessor(
      { findOne } as unknown as ItemsRepository,
      {} as UsersRepository,
      {} as UserPreferencesRepository,
      { deliver } as unknown as DeliveryService,
      {} as ReminderSchedulerService,
    );
    const data: ReminderLeadJob = {
      itemId: 'event-1',
      userId: 'user-1',
      dueAt: dueAt.toISOString(),
      leadMinutes: 15,
      attemptsPerOccurrence: 3,
      attemptsAtOccurrenceStart: 2,
    };
    const job = {
      name: REMINDER_LEAD_JOB,
      data,
      opts: { attempts: 3 },
      attemptsMade: 2,
      isActive: vi.fn().mockResolvedValue(true),
      moveToDelayed,
    } as unknown as Job<ReminderLeadJob>;

    await expect(processor.process(job, 'worker-token')).rejects.toBeInstanceOf(
      DelayedError,
    );
    expect(job.opts.attempts).toBe(5);
    expect(moveToDelayed).toHaveBeenCalledWith(
      dueAt.getTime() - 15 * 60 * 1000,
      'worker-token',
    );
    expect(findOne).not.toHaveBeenCalled();
    expect(deliver).not.toHaveBeenCalled();
  });
});
