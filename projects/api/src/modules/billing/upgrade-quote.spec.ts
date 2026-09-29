import type { Subscription } from '../../database/entities/index.js';
import {
  BILLING_PRICES,
  extendPeriod,
  upgradeQuote,
} from './billing.service.js';

const start = new Date('2026-09-01T00:00:00Z');
const end = new Date('2026-10-01T00:00:00Z');

describe('Small yearly billing', () => {
  it('charges Rp150.000 for a full year', () => {
    expect(BILLING_PRICES.small_yearly).toBe(150000);
    expect(extendPeriod(start, 'small_yearly')).toEqual(
      new Date('2027-09-01T00:00:00Z'),
    );
  });
});

function proMonthly(overrides: Partial<Subscription> = {}): Subscription {
  return {
    plan: 'pro_monthly',
    priceIdr: 29000,
    currentPeriodStart: start,
    currentPeriodEnd: end,
    ...overrides,
  } as Subscription;
}

describe('upgradeQuote', () => {
  const user = { plan: 'pro' as const, planExpiresAt: end };

  it('charges the price gap for the share of the period left', () => {
    const halfway = new Date('2026-09-16T00:00:00Z');

    expect(upgradeQuote(user, proMonthly(), halfway)).toEqual({
      plan: 'max_monthly',
      amountIdr: 10000,
      activeUntil: end,
    });
  });

  it('rounds up to the thousand and never goes below it', () => {
    const lastDay = new Date('2026-09-30T00:00:00Z');

    expect(upgradeQuote(user, proMonthly(), lastDay)?.amountIdr).toBe(1000);
  });

  it('counts from the price the subscriber locked, not the list price', () => {
    const halfway = new Date('2026-09-16T00:00:00Z');

    expect(
      upgradeQuote(user, proMonthly({ priceIdr: 19000 }), halfway)?.amountIdr,
    ).toBe(15000);
  });

  it('keeps yearly Pro on a yearly Max', () => {
    const yearEnd = new Date('2027-09-01T00:00:00Z');
    const quote = upgradeQuote(
      { plan: 'pro', planExpiresAt: yearEnd },
      proMonthly({
        plan: 'pro_yearly',
        priceIdr: 249000,
        currentPeriodEnd: yearEnd,
      }),
      start,
    );

    expect(quote).toEqual({
      plan: 'max_yearly',
      amountIdr: 170000,
      activeUntil: yearEnd,
    });
  });

  it('offers nothing to Max, Free, or a plan about to run out', () => {
    const halfway = new Date('2026-09-16T00:00:00Z');
    const minutesLeft = new Date(end.getTime() - 5 * 60_000);

    expect(
      upgradeQuote({ ...user, plan: 'max' }, proMonthly(), halfway),
    ).toBeNull();
    expect(upgradeQuote({ ...user, plan: 'free' }, null, halfway)).toBeNull();
    expect(upgradeQuote(user, proMonthly(), minutesLeft)).toBeNull();
  });
});
