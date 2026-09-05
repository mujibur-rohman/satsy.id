import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UserPreference } from '../../database/entities/index.js';

/**
 * Not a ScopedRepository: `user_id` is the primary key here, so a row cannot
 * be addressed without naming its owner in the first place.
 */
@Injectable()
export class UserPreferencesRepository {
  constructor(
    @InjectRepository(UserPreference)
    private readonly repository: Repository<UserPreference>,
  ) {}

  find(userId: string): Promise<UserPreference | null> {
    return this.repository.findOne({ where: { userId } });
  }

  /**
   * Onboarding writes preferences one screen at a time, and a user who closes
   * the tab comes back to a half-filled row (F01 §7). Upsert keeps each screen
   * independent of whether the earlier ones ran.
   */
  async upsert(userId: string, patch: Partial<UserPreference>): Promise<void> {
    await this.repository.upsert({ ...patch, userId }, ['userId']);
  }
}
