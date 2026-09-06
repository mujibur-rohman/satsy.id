import {
  activeReminderLimit,
  canStartTrial,
  canUseWhatsApp,
  isProActive,
  trialExpiryFrom,
} from './plan.js';

const now = new Date('2026-09-05T00:00:00Z');
const inAWeek = new Date('2026-09-12T00:00:00Z');
const yesterday = new Date('2026-09-04T00:00:00Z');
const fourDaysAgo = new Date('2026-09-01T00:00:00Z');

describe('plan rules', () => {
  it('treats a live trial as Pro, WhatsApp included', () => {
    const user = { plan: 'trial' as const, planExpiresAt: inAWeek };

    expect(isProActive(user, now)).toBe(true);
    expect(canUseWhatsApp(user, now)).toBe(true);
  });

  it('keeps a lapsed trial active during its three-day grace period', () => {
    const user = { plan: 'trial' as const, planExpiresAt: yesterday };

    expect(isProActive(user, now)).toBe(true);
    expect(canUseWhatsApp(user, now)).toBe(true);
  });

  it('drops a trial after its grace period', () => {
    const user = { plan: 'trial' as const, planExpiresAt: fourDaysAgo };

    expect(isProActive(user, now)).toBe(false);
    expect(canUseWhatsApp(user, now)).toBe(false);
  });

  it('keeps WhatsApp away from the free plan', () => {
    expect(canUseWhatsApp({ plan: 'free', planExpiresAt: null }, now)).toBe(
      false,
    );
  });

  it('treats Pro without an expiry as open ended', () => {
    expect(isProActive({ plan: 'pro', planExpiresAt: null }, now)).toBe(true);
  });

  it('allows the trial once and never again', () => {
    expect(canStartTrial({ trialUsedAt: null })).toBe(true);
    expect(canStartTrial({ trialUsedAt: yesterday })).toBe(false);
  });

  it('caps reminders on free and uncaps them on Pro', () => {
    expect(
      activeReminderLimit({ plan: 'free', planExpiresAt: null }, now),
    ).toBe(10);
    expect(
      activeReminderLimit({ plan: 'trial', planExpiresAt: inAWeek }, now),
    ).toBeNull();
    expect(
      activeReminderLimit({ plan: 'pro', planExpiresAt: null }, now),
    ).toBeNull();
  });

  it('caps a trial after its grace period again', () => {
    expect(
      activeReminderLimit({ plan: 'trial', planExpiresAt: fourDaysAgo }, now),
    ).toBe(10);
  });

  it('ends the trial seven days out', () => {
    expect(trialExpiryFrom(now).toISOString()).toBe('2026-09-12T00:00:00.000Z');
  });
});
