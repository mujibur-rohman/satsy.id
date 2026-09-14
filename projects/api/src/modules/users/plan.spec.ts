import {
  canAccessStoredFiles,
  canSendMedia,
  canStartTrial,
  canUseVoice,
  canUseWhatsApp,
  planLimits,
  planTier,
  storageLimitBytes,
  trialExpiryFrom,
} from './plan.js';

const now = new Date('2026-09-05T00:00:00Z');
const inAWeek = new Date('2026-09-12T00:00:00Z');
const yesterday = new Date('2026-09-04T00:00:00Z');
const fourDaysAgo = new Date('2026-09-01T00:00:00Z');

describe('plan rules', () => {
  it('treats a live trial as Pro, WhatsApp included', () => {
    const user = { plan: 'trial' as const, planExpiresAt: inAWeek };

    expect(canUseWhatsApp(user, now)).toBe(true);
  });

  it('keeps a lapsed trial active during its three-day grace period', () => {
    const user = { plan: 'trial' as const, planExpiresAt: yesterday };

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

  it('drops a trial after its grace period', () => {
    const user = { plan: 'trial' as const, planExpiresAt: fourDaysAgo };

    expect(canUseWhatsApp(user, now)).toBe(false);
  });

  it('keeps WhatsApp away from the free plan', () => {
    expect(canUseWhatsApp({ plan: 'free', planExpiresAt: null }, now)).toBe(
      false,
    );
  });

  it('treats Pro without an expiry as open ended', () => {
    expect(planTier({ plan: 'pro', planExpiresAt: null }, now)).toBe('pro');
  });

  it('allows the trial once and never again', () => {
    expect(canStartTrial({ trialUsedAt: null })).toBe(true);
    expect(canStartTrial({ trialUsedAt: yesterday })).toBe(false);
  });

  it('resolves a trial to the Pro tier and Max to its own', () => {
    expect(planTier({ plan: 'trial', planExpiresAt: inAWeek }, now)).toBe(
      'pro',
    );
    expect(planTier({ plan: 'max', planExpiresAt: inAWeek }, now)).toBe('max');
    expect(planTier({ plan: 'max', planExpiresAt: fourDaysAgo }, now)).toBe(
      'free',
    );
  });

  it('caps creation per day on free and loosens it up the tiers', () => {
    const free = planLimits({ plan: 'free', planExpiresAt: null }, now);
    const pro = planLimits({ plan: 'pro', planExpiresAt: null }, now);
    const max = planLimits({ plan: 'max', planExpiresAt: inAWeek }, now);

    expect(free.remindersPerDay).toBe(3);
    expect(free.tasksPerDay).toBe(3);
    expect(free.eventsPerMonth).toBe(3);

    expect(pro.remindersPerDay).toBeNull();
    expect(pro.tasksPerDay).toBe(15);
    expect(pro.eventsPerMonth).toBe(10);

    expect(max.remindersPerDay).toBeNull();
    expect(max.tasksPerDay).toBeNull();
    expect(max.eventsPerMonth).toBeNull();
  });

  it('holds five permanent notes on free, fifty on Pro, all of them on Max', () => {
    expect(planLimits({ plan: 'free', planExpiresAt: null }, now).notes).toBe(
      5,
    );
    expect(planLimits({ plan: 'pro', planExpiresAt: null }, now).notes).toBe(
      50,
    );
    expect(
      planLimits({ plan: 'max', planExpiresAt: inAWeek }, now).notes,
    ).toBeNull();
  });

  it('gives a lapsed trial the free limits back, not its data', () => {
    const lapsed = { plan: 'trial' as const, planExpiresAt: fourDaysAgo };

    expect(planLimits(lapsed, now).remindersPerDay).toBe(3);
    expect(planLimits(lapsed, now).notes).toBe(5);
  });

  it('refuses media on free entirely rather than metering it', () => {
    const free = { plan: 'free' as const, planExpiresAt: null };

    expect(canSendMedia(free, now)).toBe(false);
    expect(canUseVoice(free, now)).toBe(false);
    expect(storageLimitBytes(free, now)).toBe(0);
  });

  it('keeps old files downloadable during the storage retention window', () => {
    expect(
      canAccessStoredFiles(
        {
          plan: 'free',
          planExpiresAt: null,
          storagePurgeAt: inAWeek,
        },
        now,
      ),
    ).toBe(true);
    expect(
      canAccessStoredFiles(
        {
          plan: 'free',
          planExpiresAt: null,
          storagePurgeAt: yesterday,
        },
        now,
      ),
    ).toBe(false);
  });

  it('allows paid users to access files without a retention deadline', () => {
    expect(
      canAccessStoredFiles(
        { plan: 'pro', planExpiresAt: null, storagePurgeAt: null },
        now,
      ),
    ).toBe(true);
  });

  it('scales storage with the tier', () => {
    expect(storageLimitBytes({ plan: 'pro', planExpiresAt: null }, now)).toBe(
      15 * 1024 ** 3,
    );
    expect(
      storageLimitBytes({ plan: 'max', planExpiresAt: inAWeek }, now),
    ).toBe(35 * 1024 ** 3);
  });

  it('keeps group chat and calendar sync where F11 §2 puts them', () => {
    const free = planLimits({ plan: 'free', planExpiresAt: null }, now);
    const pro = planLimits({ plan: 'pro', planExpiresAt: null }, now);
    const max = planLimits({ plan: 'max', planExpiresAt: inAWeek }, now);

    expect([free.groups, pro.groups, max.groups]).toEqual([false, false, true]);
    expect([free.calendarSync, pro.calendarSync, max.calendarSync]).toEqual([
      false,
      true,
      true,
    ]);
  });

  it('ends the trial seven days out', () => {
    expect(trialExpiryFrom(now).toISOString()).toBe('2026-09-12T00:00:00.000Z');
  });
});
