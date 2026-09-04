import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../../database/entities/index.js';

export interface GoogleProfile {
  googleSub: string;
  email: string;
  displayName: string | null;
}

/**
 * `users` is the only table that is not owned by a user, so it does not go
 * through ScopedRepository — it is the thing everything else is scoped to.
 */
@Injectable()
export class UsersRepository {
  constructor(
    @InjectRepository(User) private readonly repository: Repository<User>,
  ) {}

  findById(id: string): Promise<User | null> {
    return this.repository.findOne({ where: { id } });
  }

  /**
   * `withDeleted` on purpose. `google_sub` is UNIQUE across live and
   * soft-deleted rows alike, so a deleted account still holds its identity —
   * finding it is what lets the same person sign back in instead of colliding
   * with their own tombstone.
   */
  findByGoogleSub(googleSub: string): Promise<User | null> {
    return this.repository.findOne({ where: { googleSub }, withDeleted: true });
  }

  create(profile: GoogleProfile, timezone: string): Promise<User> {
    return this.repository.save(
      this.repository.create({ ...profile, timezone }),
    );
  }

  /** Name and address can change on the Google side; the subject id cannot. */
  async refreshProfile(id: string, profile: GoogleProfile): Promise<void> {
    await this.repository.update(id, {
      email: profile.email,
      displayName: profile.displayName,
    });
  }

  async restore(id: string): Promise<void> {
    await this.repository.restore(id);
  }

  async markOnboarded(id: string): Promise<void> {
    await this.repository.update(id, { onboardedAt: new Date() });
  }
}
