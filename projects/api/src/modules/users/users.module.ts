import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User, UserPreference } from '../../database/entities/index.js';
import { UserPreferencesRepository } from './user-preferences.repository.js';
import { UsersRepository } from './users.repository.js';
import { AuditModule } from '../audit/audit.module.js';
import { RemindersModule } from '../reminders/reminders.module.js';
import { UserPreferencesController } from './user-preferences.controller.js';
import { UserPreferencesService } from './user-preferences.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([User, UserPreference]),
    AuditModule,
    RemindersModule,
  ],
  controllers: [UserPreferencesController],
  providers: [
    UsersRepository,
    UserPreferencesRepository,
    UserPreferencesService,
  ],
  exports: [UsersRepository, UserPreferencesRepository],
})
export class UsersModule {}
