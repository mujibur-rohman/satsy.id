import { randomUUID } from 'node:crypto';
import { Test, type TestingModule } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { configuration } from '../src/config/configuration.js';
import { validateEnv } from '../src/config/env.validation.js';
import { DatabaseModule } from '../src/database/database.module.js';
import { inTransaction } from '../src/database/transaction-context.js';
import {
  Payment,
  Subscription,
  User,
  UsageCounter,
} from '../src/database/entities/index.js';
import { BillingModule } from '../src/modules/billing/billing.module.js';
import {
  BillingService,
  paymentView,
} from '../src/modules/billing/billing.service.js';
import {
  PaymentGateway,
  type GatewayChannel,
  type GatewayOrder,
  type GatewayStatus,
} from '../src/modules/billing/payment-gateway.js';
import { MailQueue } from '../src/modules/mail/mail-queue.service.js';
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
  lastOrder: GatewayOrder | null = null;
  current: GatewayStatus = unpaid();

  async channels(): Promise<GatewayChannel[]> {
    return [
      {
        code: 'QRIS2',
        name: 'QRIS',
        group: 'qris',
        iconUrl: null,
        minAmount: 1_000,
        maxAmount: 5_000_000,
      },
      {
        code: 'BRIVA',
        name: 'BRI Virtual Account',
        group: 'virtual_account',
        iconUrl: null,
        minAmount: null,
        maxAmount: null,
      },
      {
        code: 'TINYVA',
        name: 'Tiny VA',
        group: 'virtual_account',
        iconUrl: null,
        minAmount: null,
        maxAmount: 10_000,
      },
    ];
  }

  async charge(order: GatewayOrder): Promise<GatewayStatus> {
    this.charges += 1;
    this.lastOrder = order;
    this.current = {
      ...this.current,
      reference: `T-TEST-${randomUUID()}`,
      merchantRef: order.merchantRef,
      amount: order.amount,
      method: order.method,
      ...(order.method === 'BRIVA'
        ? {
            qrUrl: null,
            payCode: '8888123456',
            paymentName: 'BRI Virtual Account',
          }
        : {}),
    };
    return this.current;
  }

  async status(): Promise<GatewayStatus> {
    return this.current;
  }

  verifyCallback(): boolean {
    return true;
  }
}

function unpaid(): GatewayStatus {
  return {
    merchantRef: '',
    reference: `T-TEST-${randomUUID()}`,
    amount: 29_000,
    status: 'UNPAID',
    method: 'QRIS2',
    paymentName: 'QRIS',
    qrUrl: 'https://tripay.test/qr.png',
    payCode: null,
    checkoutUrl: 'https://tripay.test/checkout/T-TEST',
    instructions: [{ title: 'Scan', steps: ['Buka aplikasi', 'Scan QR'] }],
  };
}

class FakeMail {
  sent: string[] = [];
  async enqueue(_message: unknown, key: string): Promise<void> {
    this.sent.push(key);
  }
}

describe('Usage and billing (e2e)', () => {
  let moduleRef: TestingModule;
  let source: DataSource;
  let usage: UsageService;
  let billing: BillingService;
  let gateway: FakeTripay;
  let mail: FakeMail;
  let user: User;

  beforeAll(async () => {
    gateway = new FakeTripay();
    mail = new FakeMail();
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
      .overrideProvider(MailQueue)
      .useValue(mail)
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
    gateway.current = unpaid();
    mail.sent = [];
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
      billing.checkout(user, 'pro_monthly', 'QRIS2', requestKey),
      billing.checkout(user, 'pro_monthly', 'QRIS2', requestKey),
    ]);
    expect(first.id).toBe(duplicate.id);
    expect(gateway.charges).toBe(1);
    expect(gateway.lastOrder).toMatchObject({
      method: 'QRIS2',
      item: { sku: 'SATSY-PRO-MONTHLY' },
    });
    expect(gateway.lastOrder?.returnUrl).toMatch(`/checkout/${first.id}`);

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
    expect(mail.sent).toEqual([`payment-paid:${first.id}`]);
  });

  it('hands back the open code instead of charging again', async () => {
    const first = await billing.checkout(
      user,
      'max_monthly',
      'QRIS2',
      randomUUID(),
    );
    const again = await billing.checkout(
      user,
      'max_monthly',
      'QRIS2',
      randomUUID(),
    );
    expect(again.id).toBe(first.id);
    expect(gateway.charges).toBe(1);

    const otherMethod = await billing.checkout(
      user,
      'max_monthly',
      'BRIVA',
      randomUUID(),
    );
    expect(otherMethod.id).not.toBe(first.id);
    expect(otherMethod.payCode).toBe('8888123456');
    // A bank transfer is not done in fifteen minutes.
    expect(otherMethod.expiresAt.getTime() - Date.now()).toBeGreaterThan(
      23 * 3_600_000,
    );
  });

  it('refuses channels the gateway does not offer or cannot take', async () => {
    await expect(
      billing.checkout(user, 'pro_monthly', 'NOPE', randomUUID()),
    ).rejects.toThrow('tidak tersedia');
    await expect(
      billing.checkout(user, 'pro_yearly', 'TINYVA', randomUUID()),
    ).rejects.toThrow('nominal');
    expect(gateway.charges).toBe(0);
  });

  it('shows an unseen lapsed code as expired', async () => {
    const payment = await billing.checkout(
      user,
      'pro_monthly',
      'QRIS2',
      randomUUID(),
    );
    const view = paymentView(
      payment,
      new Date(payment.expiresAt.getTime() + 1),
    );
    expect(view).toMatchObject({ status: 'expired', paymentName: 'QRIS' });
    expect(view).not.toHaveProperty('requestKey');
    expect(view).not.toHaveProperty('userId');
  });

  it('activates from a verified callback and moves onboarding past the plan', async () => {
    user.onboardingStep = 'survey';
    await source.getRepository(User).save(user);
    const payment = await billing.checkout(
      user,
      'pro_yearly',
      'QRIS2',
      randomUUID(),
    );
    gateway.current = { ...gateway.current, status: 'PAID' };
    const body = {
      merchant_ref: payment.gatewayOrderId,
      reference: payment.gatewayReference,
      total_amount: payment.amountIdr,
      is_closed_payment: 1,
      status: 'PAID',
    };
    await expect(
      billing.webhook(
        body,
        Buffer.from(JSON.stringify(body)),
        'a'.repeat(64),
        'payment_status',
      ),
    ).resolves.toEqual({ success: true });

    const updated = await source
      .getRepository(User)
      .findOneByOrFail({ id: user.id });
    expect(updated.plan).toBe('pro');
    expect(updated.onboardingStep).toBe('plan');
    expect((await billing.payment(user.id, payment.id)).status).toBe('paid');
  });

  /** A paid Pro monthly halfway through: 15 days gone, 15 left. */
  async function proHalfway(): Promise<Date> {
    const payment = await billing.checkout(
      user,
      'pro_monthly',
      'QRIS2',
      randomUUID(),
    );
    gateway.current = { ...gateway.current, status: 'PAID' };
    await billing.refresh(user.id, payment.id);
    const day = 86_400_000;
    const end = new Date(Date.now() + 15 * day);
    await source.getRepository(Subscription).update(
      { userId: user.id },
      {
        currentPeriodStart: new Date(end.getTime() - 30 * day),
        currentPeriodEnd: end,
      },
    );
    await source.getRepository(User).update(user.id, { planExpiresAt: end });
    gateway.current = unpaid();
    return end;
  }

  it('upgrades Pro to Max for the days left, keeping the end date', async () => {
    const end = await proHalfway();
    const summary = await billing.summary(user);
    expect(summary.upgrade).toMatchObject({
      plan: 'max_monthly',
      amountIdr: 10_000,
    });

    const payment = await billing.checkout(
      user,
      'max_monthly',
      'QRIS2',
      randomUUID(),
    );
    expect(payment).toMatchObject({ kind: 'upgrade', amountIdr: 10_000 });
    expect(payment.expiresAt.getTime()).toBeLessThanOrEqual(end.getTime());
    const charged = gateway.current;
    // A yearly Max is a new period, not an upgrade.
    const yearly = await billing.checkout(
      user,
      'max_yearly',
      'QRIS2',
      randomUUID(),
    );
    expect(yearly).toMatchObject({ kind: 'purchase', amountIdr: 419_000 });

    gateway.current = { ...charged, status: 'PAID' };
    await billing.refresh(user.id, payment.id);

    const updated = await source
      .getRepository(User)
      .findOneByOrFail({ id: user.id });
    expect(updated.plan).toBe('max');
    expect(updated.planExpiresAt).toEqual(end);
    expect(
      await source
        .getRepository(Subscription)
        .findOneByOrFail({ userId: user.id }),
    ).toMatchObject({ plan: 'max_monthly', priceIdr: 49_000 });
    expect((await billing.summary(user)).upgrade).toBeNull();
  });

  it('keeps a cancelled plan to its date, then drops it with no grace', async () => {
    await proHalfway();
    await billing.cancel(user);
    expect((await billing.summary(user)).subscription).toMatchObject({
      cancelAtPeriodEnd: true,
    });
    await billing.resume(user);
    expect(
      (await source.getRepository(User).findOneByOrFail({ id: user.id }))
        .planCanceledAt,
    ).toBeNull();

    await billing.cancel(user);
    await source
      .getRepository(User)
      .update(user.id, { planExpiresAt: new Date(Date.now() - 60_000) });
    await usage.withUser(user.id, async () => undefined);
    const lapsed = await source
      .getRepository(User)
      .findOneByOrFail({ id: user.id });
    expect(lapsed).toMatchObject({ plan: 'free', planCanceledAt: null });
    await expect(billing.cancel(user)).rejects.toThrow('Tidak ada langganan');
  });

  it('rejects a callback whose amount does not match', async () => {
    const payment = await billing.checkout(
      user,
      'pro_monthly',
      'QRIS2',
      randomUUID(),
    );
    const body = {
      merchant_ref: payment.gatewayOrderId,
      reference: payment.gatewayReference,
      total_amount: 1_000,
      is_closed_payment: 1,
    };
    await expect(
      billing.webhook(
        body,
        Buffer.from(JSON.stringify(body)),
        'a'.repeat(64),
        'payment_status',
      ),
    ).rejects.toThrow('tidak cocok');
  });
});
