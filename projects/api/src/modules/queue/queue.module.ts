import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BullModule } from '@nestjs/bullmq';
import type { QueueConfig } from '../../config/configuration.js';

export const REMINDERS_QUEUE = 'reminders';
export const AGENT_QUEUE = 'agent';
export const INGEST_QUEUE = 'ingest';
export const WAHA_QUEUE = 'waha-inbox';
export const CALENDAR_QUEUE = 'calendar-sync';
export const MAIL_QUEUE = 'mail';
export const PLAN_REMINDERS_QUEUE = 'plan-reminders';
export const GROUPS_QUEUE = 'groups';

/**
 * BullMQ over Redis (02-arsitektur-teknis.md §4).
 *
 * Reminder precision rests on delayed jobs rather than a table polled every
 * minute. Minute polling is how this feature breaks quietly as the user count
 * grows: it works perfectly right up until it does not.
 */
@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        connection: {
          url: config.getOrThrow<QueueConfig>('queue').redisUrl,
          // Required by BullMQ: its blocking commands must not be given up on
          // after a fixed number of retries, or a worker quietly stops
          // consuming after a network blip.
          maxRetriesPerRequest: null,
        },
        defaultJobOptions: {
          attempts: 3,
          backoff: { type: 'exponential', delay: 5000 },
          // Completed jobs are removed so a recurring reminder can reuse its
          // job id; failures are kept long enough to be looked at.
          removeOnComplete: true,
          removeOnFail: { age: 7 * 24 * 60 * 60 },
        },
      }),
    }),
    BullModule.registerQueue(
      { name: REMINDERS_QUEUE },
      { name: AGENT_QUEUE },
      { name: INGEST_QUEUE },
      { name: WAHA_QUEUE },
      { name: CALENDAR_QUEUE },
      { name: MAIL_QUEUE },
      { name: PLAN_REMINDERS_QUEUE },
      { name: GROUPS_QUEUE },
    ),
  ],
  exports: [BullModule],
})
export class QueueModule {}
