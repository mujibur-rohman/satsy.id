import { Module } from '@nestjs/common';
import { QueueModule } from '../queue/queue.module.js';
import { MailQueue } from './mail-queue.service.js';

/**
 * The producer half: import this wherever an email needs to go out.
 *
 * The worker half lives in MailWorkerModule, which only the scheduler process
 * loads — so the Resend key is only ever used from one place.
 */
@Module({
  imports: [QueueModule],
  providers: [MailQueue],
  exports: [MailQueue],
})
export class MailModule {}
