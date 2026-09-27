import { BillingModule } from './modules/billing/billing.module.js';
import { EnergyModule } from './modules/energy/energy.module.js';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { NotFoundModule } from './common/controllers/not-found.module.js';
import { configuration } from './config/configuration.js';
import { validateEnv } from './config/env.validation.js';
import { DatabaseModule } from './database/database.module.js';
import { AttachmentsModule } from './modules/attachments/attachments.module.js';
import { AuditModule } from './modules/audit/audit.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { ChannelsModule } from './modules/channels/channels.module.js';
import { CalendarModule } from './modules/calendar/calendar.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { ItemsModule } from './modules/items/items.module.js';
import { MemoriesModule } from './modules/memories/memories.module.js';
import { OnboardingModule } from './modules/onboarding/onboarding.module.js';
import { UsersModule } from './modules/users/users.module.js';
import { AdminModule } from './modules/admin/admin.module.js';
import { HeartbeatModule } from './services/heartbeat/heartbeat.module.js';
import { FinanceModule } from './modules/finance/finance.module.js';
import { DocumentsModule } from './modules/documents/documents.module.js';
import { GroupsModule } from './modules/groups/groups.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      load: [configuration],
      validate: validateEnv,
      envFilePath: ['.env.local', '.env'],
    }),
    DatabaseModule,
    BillingModule,
    EnergyModule,
    AuthModule,
    UsersModule,
    AuditModule,
    ChannelsModule,
    CalendarModule,
    OnboardingModule,
    HealthModule,
    ItemsModule,
    AttachmentsModule,
    MemoriesModule,
    AdminModule,
    FinanceModule,
    DocumentsModule,
    GroupsModule,
    HeartbeatModule.forProcess('api'),

    NotFoundModule,
  ],
})
export class AppModule {}
