import { DelayedError, type Job } from 'bullmq';
import type { Item, User } from '../../database/entities/index.js';
import type { DeliveryService } from '../delivery/delivery.service.js';
import type { ItemsRepository } from '../items/items.repository.js';
import type { UserPreferencesRepository } from '../users/user-preferences.repository.js';
import type { UsersRepository } from '../users/users.repository.js';
import { REMINDER_LEAD_JOB, type ReminderLeadJob } from './reminder-job.js';
import type { InactivityPolicy } from './inactivity.policy.js';
import type { ReminderSchedulerService } from './reminder-scheduler.service.js';

/** Existing cases predate the pause; the gate is exercised in its own spec. */
const activePolicy = {
  days: 30,
  gate: async () => 'send' as const,
  pause: async () => undefined,
  resume: async () => undefined,
} as unknown as InactivityPolicy;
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
      activePolicy,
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
      activePolicy,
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
      activePolicy,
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

/**
 * F12 §6. The behaviour worth pinning is not "a quiet user gets no reminder" —
 * it is that the occurrence is still consumed. Leaving it pending would keep
 * rescheduling it and funnel every paused occurrence into the missed digest,
 * which then lands as one wall of text the moment the user comes back.
 */
describe('RemindersProcessor inactivity pause', () => {
  const reminder = {
    id: 'item-1',
    userId: 'user-1',
    kind: 'reminder',
    status: 'active',
    title: 'Bayar listrik',
    dueAt: new Date('2026-09-12T09:00:00Z'),
    notifiedAt: null,
    deletedAt: null,
    recurrence: null,
  } as Item;

  // The processor reads the wall clock; without pinning it, the fixed dueAt
  // above falls past LATE_THRESHOLD_MS and every case lands in the digest path.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-09-12T09:00:30Z'));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  function build(gate: 'send' | 'pause-now' | 'already-paused') {
    const deliver = vi.fn().mockResolvedValue(undefined);
    const update = vi.fn().mockResolvedValue(undefined);
    const pause = vi.fn().mockResolvedValue(undefined);
    const items = {
      findOne: vi.fn().mockResolvedValue(reminder),
      update,
      create: vi.fn().mockResolvedValue(undefined),
      withLockedItems: vi.fn(
        async (
          _userId: string,
          _ids: string[],
          work: (rows: Item[], repo: unknown) => Promise<unknown>,
        ) => work([reminder], { update, create: vi.fn() }),
      ),
    } as unknown as ItemsRepository;
    const processor = new RemindersProcessor(
      items,
      {
        findById: vi
          .fn()
          .mockResolvedValue({ id: 'user-1', locale: 'id-ID', timezone: 'Asia/Jakarta' } as User),
      } as unknown as UsersRepository,
      { find: vi.fn().mockResolvedValue(null) } as unknown as UserPreferencesRepository,
      { deliver } as unknown as DeliveryService,
      { scheduleHeadsUp: vi.fn(), sync: vi.fn() } as unknown as ReminderSchedulerService,
      {
        days: 30,
        gate: async () => gate,
        pause,
        resume: async () => undefined,
      } as unknown as InactivityPolicy,
    );
    return { processor, deliver, update, pause };
  }

  const job = (dueAt: string) =>
    ({
      name: 'reminder.due',
      data: { userId: 'user-1', itemId: 'item-1', dueAt },
      opts: {},
      attemptsMade: 0,
      isActive: async () => false,
    }) as unknown as Job;

  it('sends one farewell instead of the reminder, then consumes the occurrence', async () => {
    const { processor, deliver, update, pause } = build('pause-now');
    await processor.process(job('2026-09-12T09:00:00.000Z'));

    expect(deliver).toHaveBeenCalledOnce();
    expect(deliver.mock.calls[0][1].text).toContain('30');
    expect(deliver.mock.calls[0][1].idempotencyKey).toMatch(/^paused:user-1:/);
    expect(pause).toHaveBeenCalledWith('user-1', expect.any(Date));
    expect(update).toHaveBeenCalledWith(
      'user-1',
      { id: 'item-1' },
      expect.objectContaining({ notifiedAt: expect.any(Date) }),
    );
  });

  it('stays silent for an account already paused, and still consumes it', async () => {
    const { processor, deliver, update, pause } = build('already-paused');
    await processor.process(job('2026-09-12T09:00:00.000Z'));

    expect(deliver).not.toHaveBeenCalled();
    expect(pause).not.toHaveBeenCalled();
    expect(update).toHaveBeenCalledWith(
      'user-1',
      { id: 'item-1' },
      expect.objectContaining({ notifiedAt: expect.any(Date) }),
    );
  });

  it('delivers normally for an active account', async () => {
    const { processor, deliver } = build('send');
    await processor.process(job('2026-09-12T09:00:00.000Z'));

    expect(deliver).toHaveBeenCalledOnce();
    expect(deliver.mock.calls[0][1].text).toContain('Bayar listrik');
  });
});
