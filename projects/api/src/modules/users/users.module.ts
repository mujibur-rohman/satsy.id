import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User, UserPreference } from '../../database/entities/index.js';
import { UserPreferencesRepository } from './user-preferences.repository.js';
import { UsersRepository } from './users.repository.js';

@Module({
  imports: [TypeOrmModule.forFeature([User, UserPreference])],
  providers: [UsersRepository, UserPreferencesRepository],
  exports: [UsersRepository, UserPreferencesRepository],
})
export class UsersModule {}
