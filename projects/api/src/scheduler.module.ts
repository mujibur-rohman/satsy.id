import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { configuration } from './config/configuration.js';
import { validateEnv } from './config/env.validation.js';
import { DatabaseModule } from './database/database.module.js';
import { RemindersWorkerModule } from './modules/reminders/reminders-worker.module.js';
import { CalendarWorkerModule } from './modules/calendar/calendar-worker.module.js';
import { StorageRetentionModule } from './modules/storage-retention/storage-retention.module.js';
import { MailWorkerModule } from './modules/mail/mail-worker.module.js';
import { PlanReminderModule } from './modules/billing/plan-reminder.module.js';
import { WhatsAppOutageModule } from './modules/gateway/whatsapp/whatsapp-outage.module.js';
import { HeartbeatModule } from './services/heartbeat/heartbeat.module.js';

/**
 * Root module of the scheduler process.
 *
 * It loads the reminder worker and the channel adapters it needs to send, but
 * not GatewayRunner — so it never polls Telegram. Receiving belongs to exactly
 * one process; sending does not.
 */
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      load: [configuration],
      validate: validateEnv,
      envFilePath: ['.env.local', '.env'],
    }),
    DatabaseModule,
    RemindersWorkerModule,
    CalendarWorkerModule,
    StorageRetentionModule,
    MailWorkerModule,
    PlanReminderModule,
    WhatsAppOutageModule,
    HeartbeatModule.forProcess('scheduler'),
  ],
})
export class SchedulerAppModule {}
