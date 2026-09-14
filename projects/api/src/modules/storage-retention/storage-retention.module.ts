import { Module } from '@nestjs/common';
import { AttachmentsModule } from '../attachments/attachments.module.js';
import { DeliveryModule } from '../delivery/delivery.module.js';
import { MailModule } from '../mail/mail.module.js';
import { StorageRetentionService } from './storage-retention.service.js';

@Module({
  imports: [AttachmentsModule, DeliveryModule, MailModule],
  providers: [StorageRetentionService],
})
export class StorageRetentionModule {}
