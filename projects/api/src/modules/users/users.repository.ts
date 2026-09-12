import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import {
  ONBOARDING_STEPS,
  User,
  type OnboardingStep,
} from '../../database/entities/index.js';
import type { SupportedLocale } from '../../common/types/locale.type.js';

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

  findByGoogleSub(googleSub: string): Promise<User | null> {
    return this.repository.findOneBy({ googleSub });
  }

  create(
    profile: GoogleProfile,
    timezone: string,
    locale: SupportedLocale,
  ): Promise<User> {
    return this.repository.save(
      this.repository.create({ ...profile, timezone, locale }),
    );
  }

  /** Email follows Google; display name becomes user-managed after sign-up. */
  async refreshProfile(id: string, profile: GoogleProfile): Promise<void> {
    await this.repository.update(id, { email: profile.email });
  }

  async updateDisplayName(id: string, displayName: string): Promise<void> {
    await this.repository.update(id, { displayName });
  }

  async markOnboarded(id: string): Promise<void> {
    await this.repository.update(id, { onboardedAt: new Date() });
  }

  /** F12 §6. `null` resumes reminders after the user speaks again. */
  async setRemindersPausedAt(id: string, at: Date | null): Promise<void> {
    await this.repository.update(id, { remindersPausedAt: at });
  }

  /**
   * Onboarding only ever moves forward.
   *
   * F01 §4.5 puts a "start the trial" button on the **channels** screen, the
   * last one, and it posts to `/onboarding/plan`. An unguarded write would set
   * the step back to `plan`, and the user would be sent through a screen they
   * had already finished.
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
