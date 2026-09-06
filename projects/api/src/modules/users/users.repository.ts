import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import {
  ONBOARDING_STEPS,
  User,
  type OnboardingStep,
} from '../../database/entities/index.js';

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

  /**
   * Onboarding only ever moves forward.
   *
   * F01 §4.5 puts a "start the trial" button on the **channels** screen, the
   * last one, and it posts to `/onboarding/plan`. An unguarded write would set
   * the step back to `plan`, so `nextStep` would return `proactive` and the
   * user would be asked again for a consent they already gave — recording a
   * second `consent_change` in the audit log for a decision they never made.
   *
   * Guarded in one statement rather than read-then-write: two screens finishing
   * at once must not be able to interleave into a step going backwards.
   */
  async setOnboardingStep(id: string, step: OnboardingStep): Promise<void> {
    const overwritable = ONBOARDING_STEPS.slice(
      0,
      ONBOARDING_STEPS.indexOf(step),
    );

    await this.repository
      .createQueryBuilder()
      .update(User)
      .set({ onboardingStep: step })
      .where('id = :id', { id })
      .andWhere(
        overwritable.length > 0
          ? '(onboarding_step IS NULL OR onboarding_step IN (:...overwritable))'
          : 'onboarding_step IS NULL',
        { overwritable },
      )
      .execute();
  }

  /**
   * F11 §2: the trial writes no `subscriptions` row — there is no gateway and
   * no amount. `trial_used_at` is the record that it was spent, and it is only
   * ever written once.
   */
  async startTrial(id: string, expiresAt: Date): Promise<void> {
    await this.repository.update(
      { id, trialUsedAt: IsNull() },
      { plan: 'trial', planExpiresAt: expiresAt, trialUsedAt: new Date() },
    );
  }
}
