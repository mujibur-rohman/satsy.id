import type { Queue } from 'bullmq';
import type { Item } from '../../database/entities/index.js';
import { REMINDER_DUE_JOB, REMINDER_LEAD_JOB } from './reminder-job.js';
import { ReminderSchedulerService } from './reminder-scheduler.service.js';

function scheduledItem(overrides: Partial<Item> = {}): Item {
  return {
    id: 'item-1',
    userId: 'user-1',
    kind: 'event',
    status: 'active',
    dueAt: new Date('2026-09-10T08:00:00.000Z'),
    snoozedUntil: null,
    leadMinutes: 15,
    notifiedAt: null,
    deletedAt: null,
    ...overrides,
  } as Item;
}

function setup() {
  const queue = {
    add: vi.fn().mockResolvedValue(undefined),
    remove: vi.fn().mockResolvedValue(undefined),
  } as unknown as Queue;
  return {
    queue,
    scheduler: new ReminderSchedulerService(queue),
  };
}

describe('ReminderSchedulerService event heads-up', () => {
  it('schedules only a lead job for an event', async () => {
    const { queue, scheduler } = setup();

    await scheduler.sync(
      scheduledItem(),
      'Asia/Jakarta',
      new Date('2026-09-10T07:00:00.000Z'),
    );

    expect(queue.add).toHaveBeenCalledTimes(1);
    expect(queue.add).toHaveBeenCalledWith(
      REMINDER_LEAD_JOB,
      expect.objectContaining({
        itemId: 'item-1',
        dueAt: '2026-09-10T08:00:00.000Z',
        leadMinutes: 15,
      }),
      expect.objectContaining({ jobId: 'lead-item-1', delay: 45 * 60 * 1000 }),
    );
    expect(queue.add).not.toHaveBeenCalledWith(
      REMINDER_DUE_JOB,
      expect.anything(),
      expect.anything(),
    );
  });

  it('removes an event lead job when the event is cancelled', async () => {
    const { queue, scheduler } = setup();

    await scheduler.sync(
      scheduledItem({ status: 'cancelled' }),
      'Asia/Jakarta',
    );

    expect(queue.add).not.toHaveBeenCalled();
    expect(queue.remove).toHaveBeenCalledWith('reminder-item-1');
    expect(queue.remove).toHaveBeenCalledWith('lead-item-1');
  });

  it('recovers the next future occurrence of a recurring event', async () => {
    const { queue, scheduler } = setup();

    await scheduler.sync(
      scheduledItem({
        dueAt: new Date('2026-09-03T08:00:00.000Z'),
        recurrence: 'FREQ=WEEKLY',
      }),
      'Asia/Jakarta',
      new Date('2026-09-10T09:00:00.000Z'),
    );

    expect(queue.add).toHaveBeenCalledWith(
      REMINDER_LEAD_JOB,
      expect.objectContaining({ dueAt: '2026-09-17T08:00:00.000Z' }),
      expect.objectContaining({
        delay:
          new Date('2026-09-17T07:45:00.000Z').getTime() -
          new Date('2026-09-10T09:00:00.000Z').getTime(),
      }),
    );
  });
});
