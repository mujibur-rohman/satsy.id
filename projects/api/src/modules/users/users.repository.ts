import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  ONBOARDING_STEPS,
  User,
  type OnboardingStep,
} from '../../database/entities/index.js';
import type { SupportedLocale } from '../../common/types/locale.type.js';

const LAST_SEEN_THROTTLE_MS = 5 * 60_000;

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
   * Records a sign of life, at most once every five minutes per account.
   *
   * The throttle is in the WHERE clause rather than in a read-then-write: the
   * gateway, the agent worker and a retry can all reach this within the same
   * second, and three reads that all see a stale value produce three writes.
   * One guarded UPDATE produces at most one.
   */
  async touchLastSeen(id: string, at = new Date()): Promise<void> {
    const staleBefore = new Date(at.getTime() - LAST_SEEN_THROTTLE_MS);

    await this.repository
      .createQueryBuilder()
      .update(User)
      .set({ lastSeenAt: at })
      .where('id = :id', { id })
      .andWhere('(last_seen_at IS NULL OR last_seen_at < :staleBefore)', {
        staleBefore,
      })
      .execute();
  }

  /**
   * Onboarding only ever moves forward.
   *
   * A screen can post again after a later one finished — a checkout that
   * returns to the plan screen, a second tab. An unguarded write would set the
   * step back, and the user would be sent through a screen they had already
   * finished.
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
}
