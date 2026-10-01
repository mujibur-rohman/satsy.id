import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditLog } from '../../database/entities/index.js';
import { RedisModule } from '../../services/redis/redis.module.js';
import { BillingModule } from '../billing/billing.module.js';
import { ChannelsModule } from '../channels/channels.module.js';
import { QueueModule } from '../queue/queue.module.js';
import { RemindersModule } from '../reminders/reminders.module.js';
import { UsersModule } from '../users/users.module.js';
import { VisitsModule } from '../visits/visits.module.js';
import { AdminVisitsController } from './controllers/admin-visits.controller.js';
import {
  AdminAuthController,
  AdminSessionController,
} from './controllers/admin-auth.controller.js';
import {
  AdminAiController,
  AdminAuditController,
  AdminBillingController,
} from './controllers/admin-billing.controller.js';
import {
  AdminCalendarController,
  AdminChannelsController,
  AdminStorageController,
} from './controllers/admin-channels.controller.js';
import {
  AdminOverviewController,
  AdminSystemController,
} from './controllers/admin-overview.controller.js';
import { AdminQueuesController } from './controllers/admin-queues.controller.js';
import { AdminRemindersController } from './controllers/admin-reminders.controller.js';
import { AdminUsersController } from './controllers/admin-users.controller.js';
import { AdminApiKeyGuard } from './guards/admin-api-key.guard.js';
import { AdminAiService } from './services/admin-ai.service.js';
import { AdminAuditLogService } from './services/admin-audit-log.service.js';
import { AdminAuditService } from './services/admin-audit.service.js';
import { AdminAuthService } from './services/admin-auth.service.js';
import { AdminBillingService } from './services/admin-billing.service.js';
import { AdminCacheService } from './services/admin-cache.service.js';
import { AdminCalendarService } from './services/admin-calendar.service.js';
import { AdminChannelsService } from './services/admin-channels.service.js';
import { AdminOverviewService } from './services/admin-overview.service.js';
import { AdminQueuesService } from './services/admin-queues.service.js';
import { AdminRemindersService } from './services/admin-reminders.service.js';
import { AdminStorageService } from './services/admin-storage.service.js';
import { AdminSystemService } from './services/admin-system.service.js';
import { AdminUsersService } from './services/admin-users.service.js';

/**
 * Admin app §6. Everything under `/admin`, and nothing else.
 *
 * Cross-user reads in here go through `DataSource` rather than
 * `ScopedRepository`: that repository exists precisely to force a per-owner
 * filter, and an admin query that could be scoped to one user would not be an
 * admin query. The exception is confined to this module for that reason.
 *
 * Writes are the opposite — they call the same services the product calls, so
 * quota rules, rescheduling and object cleanup are not written a second time.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([AuditLog]),
    RedisModule,
    QueueModule,
    UsersModule,
    ChannelsModule,
    BillingModule,
    RemindersModule,
    VisitsModule,
  ],
  controllers: [
    AdminAuthController,
    AdminSessionController,
    AdminOverviewController,
    AdminSystemController,
    AdminQueuesController,
    AdminChannelsController,
    AdminRemindersController,
    AdminStorageController,
    AdminCalendarController,
    AdminUsersController,
    AdminBillingController,
    AdminAiController,
    AdminAuditController,
    AdminVisitsController,
  ],
  providers: [
    AdminApiKeyGuard,
    AdminCacheService,
    AdminAuditService,
    AdminAuthService,
    AdminOverviewService,
    AdminSystemService,
    AdminQueuesService,
    AdminChannelsService,
    AdminRemindersService,
    AdminStorageService,
    AdminCalendarService,
    AdminUsersService,
    AdminBillingService,
    AdminAiService,
    AdminAuditLogService,
  ],
})
export class AdminModule {}
