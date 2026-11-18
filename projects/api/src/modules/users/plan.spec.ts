import {
  canUseWhatsApp,
  energyLimit,
  planLimits,
  planTier,
  storageLimitBytes,
} from './plan.js';

const now = new Date('2026-09-05T00:00:00Z');
const inAWeek = new Date('2026-09-12T00:00:00Z');
const yesterday = new Date('2026-09-04T00:00:00Z');
const fourDaysAgo = new Date('2026-09-01T00:00:00Z');

describe('plan rules', () => {
  it('keeps a lapsed paid plan active during its three-day grace period', () => {
    const user = { plan: 'pro' as const, planExpiresAt: yesterday };

    expect(planTier(user, now)).toBe('pro');
    expect(canUseWhatsApp(user, now)).toBe(true);
  });

  it('ends a cancelled plan on its date, without the grace period', () => {
    const user = {
      plan: 'pro' as const,
      planExpiresAt: yesterday,
      planCanceledAt: fourDaysAgo,
    };

    expect(planTier(user, now)).toBe('free');
    expect(planTier({ ...user, planExpiresAt: inAWeek }, now)).toBe('pro');
  });

  it('drops a paid plan after its grace period', () => {
    expect(planTier({ plan: 'max', planExpiresAt: inAWeek }, now)).toBe('max');
    expect(planTier({ plan: 'max', planExpiresAt: fourDaysAgo }, now)).toBe(
      'free',
    );
  });

  it('keeps WhatsApp away from the free plan', () => {
    expect(canUseWhatsApp({ plan: 'free', planExpiresAt: null }, now)).toBe(
      false,
    );
  });

  it('treats Pro without an expiry as open ended', () => {
    expect(planTier({ plan: 'pro', planExpiresAt: null }, now)).toBe('pro');
  });

  it('gives Small 100 energy, 5 GB, WhatsApp and Calendar sync', () => {
    const small = { plan: 'small' as const, planExpiresAt: inAWeek };
    expect(energyLimit(small, now)).toBe(100);
    expect(storageLimitBytes(small, now)).toBe(5 * 1024 ** 3);
    expect(canUseWhatsApp(small, now)).toBe(true);
    expect(planLimits(small, now).calendarSync).toBe(true);
    expect(planTier({ ...small, planExpiresAt: fourDaysAgo }, now)).toBe(
      'free',
    );
  });

  it('gives 0, 300 and 1000 energy a month', () => {
    expect(energyLimit({ plan: 'free', planExpiresAt: null }, now)).toBe(0);
    expect(energyLimit({ plan: 'pro', planExpiresAt: null }, now)).toBe(300);
    expect(energyLimit({ plan: 'max', planExpiresAt: inAWeek }, now)).toBe(
      1000,
    );
  });

  it('gives a lapsed plan the free energy back', () => {
    expect(energyLimit({ plan: 'pro', planExpiresAt: fourDaysAgo }, now)).toBe(
      0,
    );
  });

  it('scales storage with the tier, free included', () => {
    expect(storageLimitBytes({ plan: 'free', planExpiresAt: null }, now)).toBe(
      50 * 1024 ** 2,
    );
    expect(storageLimitBytes({ plan: 'pro', planExpiresAt: null }, now)).toBe(
      15 * 1024 ** 3,
    );
    expect(
      storageLimitBytes({ plan: 'max', planExpiresAt: inAWeek }, now),
    ).toBe(35 * 1024 ** 3);
  });

  it('puts calendar sync on every plan and group chat on Max only', () => {
    const free = planLimits({ plan: 'free', planExpiresAt: null }, now);
    const pro = planLimits({ plan: 'pro', planExpiresAt: null }, now);
    const max = planLimits({ plan: 'max', planExpiresAt: inAWeek }, now);

    expect([free.groups, pro.groups, max.groups]).toEqual([false, false, true]);
    expect([free.calendarSync, pro.calendarSync, max.calendarSync]).toEqual([
      true,
      true,
      true,
    ]);
  });
});
