import type { Item } from '../../database/entities/index.js';
import type { ItemsRepository } from '../items/items.repository.js';
import type { ReminderSchedulerService } from './reminder-scheduler.service.js';
import { RemindersRecovery } from './reminders.recovery.js';

describe('RemindersRecovery', () => {
  it('rebuilds future stable jobs and still requests missed digests', async () => {
    const event = {
      id: 'event-1',
      userId: 'user-1',
      user: { timezone: 'Asia/Makassar' },
    } as Item;
    const items = {
      usersOwedReminders: vi.fn().mockResolvedValue(['user-2']),
      futureScheduleCandidates: vi.fn().mockResolvedValue([event]),
    } as unknown as ItemsRepository;
    const scheduler = {
      sync: vi.fn().mockResolvedValue(undefined),
      requestMissedDigest: vi.fn().mockResolvedValue(undefined),
    } as unknown as ReminderSchedulerService;

    await new RemindersRecovery(items, scheduler).onApplicationBootstrap();

    expect(scheduler.sync).toHaveBeenCalledWith(
      event,
      'Asia/Makassar',
      expect.any(Date),
    );
    expect(scheduler.requestMissedDigest).toHaveBeenCalledWith(
      'user-2',
      10_000,
    );
  });
});
