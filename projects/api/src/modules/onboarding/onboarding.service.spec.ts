import { describe, expect, it, vi } from 'vitest';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import type { User } from '../../database/entities/index.js';
import type { UsersRepository } from '../users/users.repository.js';
import type { UserPreferencesRepository } from '../users/user-preferences.repository.js';
import type { UserPreferencesService } from '../users/user-preferences.service.js';
import type { ChannelLinkingService } from '../channels/channel-linking.service.js';
import { OnboardingService } from './onboarding.service.js';
import { SurveyDto } from './dto/onboarding.dto.js';
import { firstActionWelcome } from './first-action.js';

const user = { id: 'user-1' } as User;
describe('needs and timezone onboarding', () => {
  it('saves needs, timezone, and the close friend default before advancing', async () => {
    const upsert = vi.fn().mockResolvedValue(undefined);
    const setOnboardingStep = vi.fn();
    const update = vi.fn().mockResolvedValue(undefined);
    const service = new OnboardingService(
      { setOnboardingStep } as unknown as UsersRepository,
      { upsert } as unknown as UserPreferencesRepository,
      {} as ChannelLinkingService,
      { update } as unknown as UserPreferencesService,
    );
    await service.saveSurvey(
      { ...user, timezone: 'Asia/Jakarta' },
      {
        needs: ['files', 'tasks'],
        timezone: 'Asia/Makassar',
      },
    );
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'user-1' }),
      { timezone: 'Asia/Makassar' },
    );
    expect(upsert).toHaveBeenCalledWith('user-1', {
      needs: ['files', 'tasks'],
      persona: 'ramah',
    });
    expect(setOnboardingStep).toHaveBeenCalledWith('user-1', 'survey');
    await service.saveSurvey(user, {});
    expect(upsert).toHaveBeenLastCalledWith('user-1', {
      needs: [],
      persona: 'ramah',
    });
    expect(update).toHaveBeenCalledTimes(1);
  });
  it('does not advance when saving preferences fails', async () => {
    const setOnboardingStep = vi.fn();
    const service = new OnboardingService(
      { setOnboardingStep } as unknown as UsersRepository,
      {
        upsert: vi.fn().mockRejectedValue(new Error('offline')),
      } as unknown as UserPreferencesRepository,
      {} as ChannelLinkingService,
      {} as UserPreferencesService,
    );
    await expect(service.saveSurvey(user, {})).rejects.toThrow('offline');
    expect(setOnboardingStep).not.toHaveBeenCalled();
  });
  it.each([
    { needs: ['files', 'files'] },
    { needs: ['unknown'] },
    { needs: 'files' },
    { timezone: 123 },
    { timezone: 'x'.repeat(101) },
  ])('rejects invalid survey input: %j', async (input) => {
    expect(await validate(plainToInstance(SurveyDto, input))).not.toHaveLength(
      0,
    );
  });
  it('accepts all needs and skipping', async () => {
    expect(
      await validate(
        plainToInstance(SurveyDto, {
          needs: ['reminders', 'tasks', 'notes', 'files'],
          timezone: 'Asia/Jakarta',
        }),
      ),
    ).toHaveLength(0);
    expect(await validate(plainToInstance(SurveyDto, {}))).toHaveLength(0);
  });
  it('uses the first selected need and preserves the speaking style', () => {
    expect(
      firstActionWelcome('id-ID', 'ringkas', ['files', 'tasks']),
    ).toContain('dokumen yang sering Anda cari');
    expect(firstActionWelcome('id-ID', 'ramah', ['files'])).toContain(
      'aku ambilkan',
    );
    expect(firstActionWelcome('en-US', 'tegas', ['tasks'])).toContain(
      'Add a task',
    );
    expect(firstActionWelcome('id-ID', 'ramah', [])).toContain(
      'Mau mulai apa hari ini',
    );
  });
});

describe('continuing onboarding after checkout', () => {
  const service = (setOnboardingStep = vi.fn()) =>
    new OnboardingService(
      { setOnboardingStep } as unknown as UsersRepository,
      {} as UserPreferencesRepository,
      {} as ChannelLinkingService,
      {} as UserPreferencesService,
    );
  const future = new Date(Date.now() + 30 * 86_400_000);

  it.each(['pro', 'max'] as const)(
    'advances once %s has been granted',
    async (plan) => {
      const setOnboardingStep = vi.fn();
      await service(setOnboardingStep).choosePlan(
        { id: 'user-1', plan, planExpiresAt: future } as User,
        { plan: 'paid' },
      );
      expect(setOnboardingStep).toHaveBeenCalledWith('user-1', 'plan');
    },
  );

  it.each([
    { plan: 'free', planExpiresAt: null },
    { plan: 'max', planExpiresAt: new Date('2020-01-01') },
    { plan: 'pro', planExpiresAt: new Date('2020-01-01') },
  ])('refuses an account that has not paid: %j', async (state) => {
    const setOnboardingStep = vi.fn();
    await expect(
      service(setOnboardingStep).choosePlan(
        { id: 'user-1', ...state } as User,
        { plan: 'paid' },
      ),
    ).rejects.toThrow();
    expect(setOnboardingStep).not.toHaveBeenCalled();
  });
});
