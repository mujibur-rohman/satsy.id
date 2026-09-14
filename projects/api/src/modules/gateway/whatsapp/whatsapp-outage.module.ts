import { Module } from '@nestjs/common';
import { MailModule } from '../../mail/mail.module.js';
import { QueueModule } from '../../queue/queue.module.js';
import { GatewayModule } from '../gateway.module.js';
import { WhatsAppOutageService } from './whatsapp-outage.service.js';

/** Scheduler only: one process watching the session is enough, and several would race. */
@Module({
  imports: [GatewayModule, MailModule, QueueModule],
  providers: [WhatsAppOutageService],
})
export class WhatsAppOutageModule {}
