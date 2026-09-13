import { Module } from '@nestjs/common';
import { QueueModule } from '../queue/queue.module.js';
import { MailProcessor } from './mail.processor.js';
import { ResendClient } from './resend.client.js';

@Module({
  imports: [QueueModule],
  providers: [ResendClient, MailProcessor],
})
export class MailWorkerModule {}
