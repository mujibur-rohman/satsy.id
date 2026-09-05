import { Module } from '@nestjs/common';
import { DeliveryModule } from '../delivery/delivery.module.js';
import { ItemsModule } from '../items/items.module.js';
import { UsersModule } from '../users/users.module.js';
import { RemindersModule } from './reminders.module.js';
import { RemindersProcessor } from './reminders.processor.js';
import { RemindersRecovery } from './reminders.recovery.js';

/**
 * The consumer half. Loaded by the scheduler process alone: an API instance
 * that also consumed the queue would send reminders from every replica.
 */
@Module({
  imports: [RemindersModule, ItemsModule, UsersModule, DeliveryModule],
  providers: [RemindersProcessor, RemindersRecovery],
})
export class RemindersWorkerModule {}
