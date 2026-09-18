import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { ItemsRepository } from '../items/items.repository.js';
import { ReminderSchedulerService } from './reminder-scheduler.service.js';

/** Enough for the process to settle before it starts sending. */
const STARTUP_DIGEST_DELAY_MS = 10 * 1000;

/**
 * Catches up on whatever came due while the scheduler was not running.
 *
 * Delayed jobs alone are not enough: Redis can be flushed, a reminder can be
 * created while the scheduler is down, and a job can be lost. The database
 * knows which reminders were never delivered, so on boot that question is
 * asked directly rather than trusted to the queue.
 */
@Injectable()
export class RemindersRecovery implements OnApplicationBootstrap {
  private readonly logger = new Logger(RemindersRecovery.name);

  constructor(
    private readonly items: ItemsRepository,
    private readonly scheduler: ReminderSchedulerService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    const now = new Date();
    const [owed, scheduled] = await Promise.all([
      this.items.usersOwedReminders(now),
      this.items.futureScheduleCandidates(now),
    ]);

    for (const item of scheduled) {
      await this.scheduler.sync(
        item,
        item.user?.timezone ?? 'Asia/Jakarta',
        now,
      );
    }
    if (scheduled.length > 0) {
      this.logger.log(`Rebuilt ${scheduled.length} scheduled item job(s)`);
    }

    if (owed.length > 0) {
      this.logger.log(
        `${owed.length} account(s) missed reminders while the scheduler was down`,
      );

      for (const userId of owed) {
        await this.scheduler.requestMissedDigest(
          userId,
          STARTUP_DIGEST_DELAY_MS,
        );
      }
    }
  }
}
