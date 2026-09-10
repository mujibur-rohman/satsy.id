import { UsageModule } from '../usage/usage.module.js';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Item } from '../../database/entities/index.js';
import { AttachmentsModule } from '../attachments/attachments.module.js';
import { RemindersModule } from '../reminders/reminders.module.js';
import { CalendarModule } from '../calendar/calendar.module.js';
import { ItemsController } from './items.controller.js';
import { ItemsRepository } from './items.repository.js';
import { ItemsService } from './items.service.js';

/**
 * Exports the service and the scoped repository, but never `TypeOrmModule`:
 * the raw `Repository<Item>` stays inside this module, so no caller anywhere
 * can reach an item without naming its owner. Business rules live in
 * ItemsService, and that is what the agent tools will call.
 */
@Module({
  imports: [
    UsageModule,
    TypeOrmModule.forFeature([Item]),
    RemindersModule,
    AttachmentsModule,
    CalendarModule,
  ],
  controllers: [ItemsController],
  providers: [ItemsService, ItemsRepository],
  exports: [ItemsService, ItemsRepository],
})
export class ItemsModule {}
