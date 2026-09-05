import { Module } from '@nestjs/common';
import { QueueModule } from '../queue/queue.module.js';
import { ReminderSchedulerService } from './reminder-scheduler.service.js';

/**
 * The producer half: what every process that changes an item needs in order to
 * keep the queue in step with the database. It knows about the queue and
 * nothing else, so ItemsModule can depend on it without a cycle.
 *
 * The worker half lives in RemindersWorkerModule, which only the scheduler
 * process loads.
 */
@Module({
  imports: [QueueModule],
  providers: [ReminderSchedulerService],
  exports: [ReminderSchedulerService],
})
export class RemindersModule {}
