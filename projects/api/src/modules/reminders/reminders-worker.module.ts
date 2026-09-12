import { Module } from '@nestjs/common';
import { DeliveryModule } from '../delivery/delivery.module.js';
import { ItemsModule } from '../items/items.module.js';
import { MessagesModule } from '../messages/messages.module.js';
import { UsersModule } from '../users/users.module.js';
import { RemindersModule } from './reminders.module.js';
import { RemindersProcessor } from './reminders.processor.js';
import { RemindersRecovery } from './reminders.recovery.js';
import { InactivityPolicy } from './inactivity.policy.js';

/**
 * The consumer half. Loaded by the scheduler process alone: an API instance
 * that also consumed the queue would send reminders from every replica.
 */
@Module({
  imports: [
    RemindersModule,
    ItemsModule,
    UsersModule,
    DeliveryModule,
    MessagesModule,
  ],
  providers: [RemindersProcessor, RemindersRecovery, InactivityPolicy],
})
export class RemindersWorkerModule {}
