import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User, UserPreference } from '../../database/entities/index.js';
import { UserPreferencesRepository } from './user-preferences.repository.js';
import { UsersRepository } from './users.repository.js';
import { AuditModule } from '../audit/audit.module.js';
import { AttachmentsModule } from '../attachments/attachments.module.js';
import { MailModule } from '../mail/mail.module.js';
import { RemindersModule } from '../reminders/reminders.module.js';
import { DataPrivacyController } from './data-privacy.controller.js';
import { DataPrivacyService } from './data-privacy.service.js';
import { UserPreferencesController } from './user-preferences.controller.js';
import { UserPreferencesService } from './user-preferences.service.js';
import { UserAccountController } from './user-account.controller.js';
import { UserAccountService } from './user-account.service.js';
import { GroupsModule } from '../groups/groups.module.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([User, UserPreference]),
    AuditModule,
    AttachmentsModule,
    MailModule,
    RemindersModule,
    GroupsModule,
  ],
  controllers: [
    UserAccountController,
    UserPreferencesController,
    DataPrivacyController,
  ],
  providers: [
    UsersRepository,
    UserAccountService,
    UserPreferencesRepository,
    UserPreferencesService,
    DataPrivacyService,
  ],
  // `DataPrivacyService` is exported so the admin module deletes accounts
  // through the very same path a user's own request takes, S3 objects
  // included. A second deletion route is a second set of rules to keep in
  // sync, and the one that drifts is the one that leaves files behind.
  exports: [
    UsersRepository,
    UserPreferencesRepository,
    UserPreferencesService,
    DataPrivacyService,
  ],
})
export class UsersModule {}
