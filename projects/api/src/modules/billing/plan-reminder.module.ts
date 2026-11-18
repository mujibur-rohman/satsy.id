import { QueueModule } from '../queue/queue.module.js';
import { DeliveryModule } from '../delivery/delivery.module.js';
import { PlanReminderQueue } from './plan-reminder-queue.service.js';
import { PlanReminderProcessor } from './plan-reminder.processor.js';
import { Module } from '@nestjs/common';
import { MailModule } from '../mail/mail.module.js';
import { PlanReminderService } from './plan-reminder.service.js';

/** Loaded by the scheduler alone: every API replica sweeping would be harmless but wasteful. */
@Module({
  imports: [MailModule, QueueModule, DeliveryModule],
  providers: [PlanReminderService, PlanReminderQueue, PlanReminderProcessor],
})
export class PlanReminderModule {}
