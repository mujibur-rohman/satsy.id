import { randomUUID } from 'node:crypto';
import { Test, type TestingModule } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { configuration } from '../src/config/configuration.js';
import { validateEnv } from '../src/config/env.validation.js';
import { DatabaseModule } from '../src/database/database.module.js';
import { inTransaction } from '../src/database/transaction-context.js';
import { Payment, User, UsageCounter } from '../src/database/entities/index.js';
import { BillingModule } from '../src/modules/billing/billing.module.js';
import { BillingService } from '../src/modules/billing/billing.service.js';
import {
  PaymentGateway,
  type GatewayStatus,
} from '../src/modules/billing/payment-gateway.js';
import { UsageModule } from '../src/modules/usage/usage.module.js';
import {
  TRIAL_AI_TURNS,
  UsageService,
  usagePeriod,
} from '../src/modules/usage/usage.service.js';
import { PLAN_LIMITS } from '../src/modules/users/plan.js';

/** Every counter row in these tests belongs to the user's own timezone. */
const monthOf = (user: User) => usagePeriod('month', user.timezone);
const dayOf = (user: User) => usagePeriod('day', user.timezone);

class FakeTripay extends PaymentGateway {
  readonly configured = true;
  charges = 0;
  current: GatewayStatus = {
    merchantRef: '',
    reference: 'T-TEST-1',
    amount: 29_000,
    status: 'UNPAID',
    method: 'QRIS2',
    qrUrl: 'https://tripay.test/qr.png',
  };

  async charge(merchantRef: string): Promise<GatewayStatus> {
    this.charges += 1;
    this.current = { ...this.current, merchantRef };
    return this.current;
  }

  async status(): Promise<GatewayStatus> {
    return this.current;
  }

  verifyCallback(): boolean {
    return true;
  }
}

describe('Usage and billing (e2e)', () => {
  let moduleRef: TestingModule;
  let source: DataSource;
  let usage: UsageService;
  let billing: BillingService;
  let gateway: FakeTripay;
  let user: User;

  beforeAll(async () => {
    gateway = new FakeTripay();
    moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          load: [configuration],
          validate: validateEnv,
          envFilePath: ['.env.local', '.env'],
        }),
        DatabaseModule,
        UsageModule,
        BillingModule,
      ],
    })
      .overrideProvider(PaymentGateway)
      .useValue(gateway)
      .compile();
    source = moduleRef.get(DataSource);
    usage = moduleRef.get(UsageService);
    billing = moduleRef.get(BillingService);
  });

  beforeEach(async () => {
    user = await source.getRepository(User).save(
      source.getRepository(User).create({
        googleSub: `billing-${randomUUID()}`,
        email: 'billing@example.test',
        displayName: 'Billing Test',
      }),
    );
    gateway.charges = 0;
  });

  afterEach(async () => {
    await source.getRepository(User).delete(user.id);
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  it('enforces the trial lifetime quota and marks Pro fair-use once', async () => {
    user.plan = 'trial';
    user.planExpiresAt = new Date(Date.now() + 86_400_000);
    await source.getRepository(User).save(user);
    await source.getRepository(UsageCounter).save({
      userId: user.id,
      periodKind: 'month',
      period: monthOf(user),
      aiTurns: TRIAL_AI_TURNS - 1,
      trialAiTurns: TRIAL_AI_TURNS - 1,
      captures: 0,
    });
    expect((await usage.consumeTurn(user)).allowed).toBe(true);
    expect((await usage.consumeTurn(user)).allowed).toBe(false);

    user.plan = 'pro';
    user.planExpiresAt = new Date(Date.now() + 86_400_000);
    await source.getRepository(User).save(user);
    await source
      .getRepository(UsageCounter)
      .update(
        { userId: user.id, periodKind: 'month', period: monthOf(user) },
        { aiTurns: PLAN_LIMITS.pro.aiTurnsPerMonth },
      );
    expect(await usage.consumeTurn(user)).toMatchObject({
      allowed: true,
      cheap: true,
      notify: true,
    });
    expect((await usage.consumeTurn(user)).notify).toBe(false);
  });

  it('rolls usage back with a failed turn', async () => {
    user.plan = 'free';
    user.planExpiresAt = null;
    await source.getRepository(User).save(user);

    await expect(
      inTransaction(source, async () => {
        await usage.consumeTurn(user);
        throw new Error('reply was not persisted');
      }),
    ).rejects.toThrow('reply was not persisted');
    expect((await usage.summary(user)).aiTurns).toBe(0);
  });

  it('stops a free account at its monthly turn budget', async () => {
    user.plan = 'free';
    user.planExpiresAt = null;
    await source.getRepository(User).save(user);
    await source.getRepository(UsageCounter).save({
      userId: user.id,
      periodKind: 'month',
      period: monthOf(user),
      aiTurns: PLAN_LIMITS.free.aiTurnsPerMonth - 1,
      trialAiTurns: 0,
    });

    // The last turn of the budget still runs, and already runs cheap: free
    // traffic is on economy routing from the first turn, not past a line.
    expect(await usage.consumeTurn(user)).toMatchObject({
      allowed: true,
      cheap: true,
    });
    expect((await usage.consumeTurn(user)).allowed).toBe(false);
  });

  it('caps reminders and tasks per day, and events per calendar month', async () => {
    user.plan = 'free';
    user.planExpiresAt = null;
    await source.getRepository(User).save(user);

    for (let i = 0; i < PLAN_LIMITS.free.remindersPerDay!; i++)
      expect((await usage.consumeReminder(user)).allowed).toBe(true);
    expect(await usage.consumeReminder(user)).toMatchObject({
      allowed: false,
      limit: 3,
    });

    // A different quota, counted separately: running out of reminders must not
    // cost the day's tasks.
    expect((await usage.consumeTask(user)).allowed).toBe(true);

    for (let i = 0; i < PLAN_LIMITS.free.eventsPerMonth!; i++)
      await usage.consumeEvent(user);
    expect((await usage.consumeEvent(user)).allowed).toBe(false);

    // Tomorrow's row is a different key, so the daily quota comes back on its
    // own rather than needing a job to reset it.
    const tomorrow = new Date(Date.now() + 86_400_000);
    expect((await usage.consumeReminder(user, tomorrow)).allowed).toBe(true);
    // The monthly one does not.
    expect((await usage.consumeEvent(user, tomorrow)).allowed).toBe(false);
  });

  it('lifts the caps Max removes', async () => {
    user.plan = 'max';
    user.planExpiresAt = new Date(Date.now() + 86_400_000);
    await source.getRepository(User).save(user);
    await source.getRepository(UsageCounter).save({
      userId: user.id,
      periodKind: 'day',
      period: dayOf(user),
      tasksCreated: 500,
    });

    expect(await usage.consumeTask(user)).toMatchObject({
      allowed: true,
      limit: null,
    });
    expect((await usage.consumeEvent(user)).limit).toBeNull();
  });

  it('creates one checkout and activates one period for duplicate updates', async () => {
    const requestKey = randomUUID();
    const [first, duplicate] = await Promise.all([
      billing.checkout(user, 'pro_monthly', requestKey),
      billing.checkout(user, 'pro_monthly', requestKey),
    ]);
    expect(first.id).toBe(duplicate.id);
    expect(gateway.charges).toBe(1);

    gateway.current = { ...gateway.current, status: 'PAID' };
    await billing.refresh(user.id, first.id);
    const expiresOnce = (
      await source.getRepository(User).findOneByOrFail({
        id: user.id,
      })
    ).planExpiresAt;
    await billing.refresh(user.id, first.id);
    const updated = await source.getRepository(User).findOneByOrFail({
      id: user.id,
    });
    expect(updated.plan).toBe('pro');
    expect(updated.planExpiresAt).toEqual(expiresOnce);
    expect(
      await source
        .getRepository(Payment)
        .countBy({ gatewayOrderId: first.gatewayOrderId }),
    ).toBe(1);
  });
});
