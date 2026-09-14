import { Module } from '@nestjs/common';
import { MailModule } from '../mail/mail.module.js';
import { PlanReminderService } from './plan-reminder.service.js';

/** Loaded by the scheduler alone: every API replica sweeping would be harmless but wasteful. */
@Module({
  imports: [MailModule],
  providers: [PlanReminderService],
})
export class PlanReminderModule {}
