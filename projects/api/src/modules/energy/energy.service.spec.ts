import type { DataSource, EntityManager } from 'typeorm';
import type { User } from '../../database/entities/index.js';
import { ENERGY_COPY, ENERGY_COPY_EN, refillDate } from './energy.copy.js';
import {
  EnergyService,
  energyCycle,
  lowEnergyThreshold,
} from './energy.service.js';
import type { PlanAccountService } from './plan-account.service.js';

const now = new Date('2026-09-15T10:00:00Z');

const account = (over: Partial<User> = {}) =>
  ({
    id: 'user-1',
    plan: 'free',
    planExpiresAt: null,
    planCanceledAt: null,
    timezone: 'Asia/Jakarta',
    // Signed up on the 9th, so every cycle starts on the 9th.
    energyAnchorAt: new Date('2026-03-09T04:00:00Z'),
    ...over,
  }) as User;

const cycle = (anchor: string, at: string, timezone = 'Asia/Jakarta') =>
  energyCycle({ timezone, energyAnchorAt: new Date(anchor) }, new Date(at));

/** A service whose month already has `spent` energy used. */
const setup = (user: User, spent: number | null, purchased = 0) => {
  const query = vi.fn().mockResolvedValue(undefined);
  const manager = {
    getRepository: () => ({
      findOneBy: async () => (spent === null ? null : { spent, purchased }),
    }),
    query,
  } as unknown as EntityManager;
  const accounts = {
    withUser: async <T>(
      _id: string,
      work: (user: User, manager: EntityManager) => Promise<T>,
    ) => work(user, manager),
  } as unknown as PlanAccountService;
  const service = new EnergyService(
    { manager } as unknown as DataSource,
    accounts,
  );

  return { service, query };
};

describe('energyCycle', () => {
  it('refills on the day the plan period started, not on the 1st', () => {
    expect(cycle('2026-08-20T03:00:00Z', '2026-09-15T10:00:00Z')).toEqual({
      period: '2026-08-20',
      refillsOn: '2026-09-20',
    });
    expect(cycle('2026-08-20T03:00:00Z', '2026-09-20T01:00:00Z')).toEqual({
      period: '2026-09-20',
      refillsOn: '2026-10-20',
    });
  });

  it('starts the first cycle on the day the account was made', () => {
    expect(cycle('2026-09-14T03:00:00Z', '2026-09-14T04:00:00Z')).toEqual({
      period: '2026-09-14',
      refillsOn: '2026-10-14',
    });
  });

  it('falls back to the last day of a month that is too short', () => {
    expect(cycle('2026-01-31T03:00:00Z', '2026-02-28T10:00:00Z')).toEqual({
      period: '2026-02-28',
      refillsOn: '2026-03-31',
    });
    // And is back on the 31st the month after, rather than staying on the 28th.
    expect(cycle('2026-01-31T03:00:00Z', '2026-03-31T10:00:00Z').period).toBe(
      '2026-03-31',
    );
  });

  it('rolls December over into January', () => {
    expect(cycle('2026-12-05T03:00:00Z', '2026-12-20T10:00:00Z')).toEqual({
      period: '2026-12-05',
      refillsOn: '2027-01-05',
    });
  });

  it('turns the cycle over where the user lives, not in UTC', () => {
    // 23:30 UTC on the 19th is already the 20th in Jakarta.
    const at = '2026-09-19T23:30:00Z';

    expect(cycle('2026-08-20T03:00:00Z', at).period).toBe('2026-09-20');
    expect(cycle('2026-08-20T03:00:00Z', at, 'UTC').period).toBe('2026-08-20');
  });

  it('falls back to UTC for a timezone it does not know', () => {
    expect(
      cycle('2026-08-20T03:00:00Z', '2026-09-15T10:00:00Z', 'Mars/Olympus')
        .period,
    ).toBe('2026-08-20');
  });
});

describe('EnergyService', () => {
  it('starts every month on a full tank', async () => {
    const { service } = setup(account({ plan: 'pro' }), null);

    expect(await service.summary(account({ plan: 'pro' }), now)).toEqual({
      tier: 'pro',
      period: '2026-09-09',
      refillsOn: '2026-10-09',
      limit: 300,
      purchased: 0,
      spent: 0,
      remaining: 300,
    });
  });

  it('grants no free energy even in a new cycle, while purchased energy remains spendable', async () => {
    const user = account();
    expect(await setup(user, null).service.summary(user, now)).toMatchObject({
      limit: 0,
      purchased: 0,
      remaining: 0,
    });
    expect(await setup(user, null).service.spend(user, now)).toMatchObject({
      allowed: false,
      tier: 'free',
    });
    expect(await setup(user, 0, 100).service.spend(user, now)).toMatchObject({
      allowed: true,
      limit: 100,
      remaining: 99,
    });
  });

  it('raises what is left the moment a plan is upgraded', async () => {
    const free = account();
    const max = account({ plan: 'max' });

    expect((await setup(free, 20).service.summary(free, now)).remaining).toBe(
      0,
    );
    expect((await setup(max, 20).service.summary(max, now)).remaining).toBe(
      980,
    );
  });

  it('spends one unit and counts it against this month', async () => {
    const user = account({ plan: 'small' });
    const { service, query } = setup(user, 5);

    expect(await service.spend(user, now)).toEqual({
      allowed: true,
      tier: 'small',
      limit: 100,
      remaining: 94,
      refillsOn: '2026-10-09',
      notice: null,
    });
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('energy_usage'),
      ['user-1', '2026-09-09'],
    );
  });

  it('stops every plan alike when the tank is empty, without spending', async () => {
    for (const plan of ['free', 'pro', 'max'] as const) {
      const user = account({ plan });
      const limit = { free: 0, pro: 300, max: 1000 }[plan];
      const { service, query } = setup(user, limit);

      expect(await service.spend(user, now)).toMatchObject({
        allowed: false,
        tier: plan,
      });
      expect(query).not.toHaveBeenCalled();
      expect(await service.hasEnergy(user, now)).toBe(false);
    }
  });

  it('says so once when energy runs low, and once more on the last unit', async () => {
    const user = account({ plan: 'small' });

    const notice = async (spent: number) => {
      const spend = await setup(user, spent).service.spend(user, now);
      return spend.allowed ? spend.notice : 'refused';
    };

    expect(lowEnergyThreshold(100)).toBe(10);
    expect(await notice(89)).toBe('low');
    expect(await notice(88)).toBe(null);
    expect(await notice(99)).toBe('last');
  });
});

describe('energy copy', () => {
  it('writes the refill date the way the reader would', () => {
    expect(refillDate('2026-10-01', 'id-ID')).toBe('1 Oktober');
    expect(refillDate('2026-10-01', 'en-US')).toBe('October 1');
  });

  it('never tells Max to upgrade', () => {
    expect(ENERGY_COPY.empty('max', '1 Oktober')).not.toContain('upgrade');
    expect(ENERGY_COPY.empty('free', '1 Oktober')).toContain('upgrade');
    expect(ENERGY_COPY_EN.last('max', 'October 1')).not.toContain('upgrade');
  });
});
