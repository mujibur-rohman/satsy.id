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
  EnergyUsage,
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
import { EnergyModule } from '../src/modules/energy/energy.module.js';
import {
  EnergyService,
  energyCycle,
} from '../src/modules/energy/energy.service.js';
import { PlanAccountService } from '../src/modules/energy/plan-account.service.js';
import { PLAN_LIMITS } from '../src/modules/users/plan.js';

/** Every energy row in these tests belongs to the user's own timezone. */
const cycleOf = (user: User) => energyCycle(user).period;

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
  async enqueueOnce(): Promise<boolean> {
    return false;
  }
  async enqueue(_message: unknown, key: string): Promise<void> {
    this.sent.push(key);
  }
}

describe('Energy and billing (e2e)', () => {
  let moduleRef: TestingModule;
  let source: DataSource;
  let energy: EnergyService;
  let accounts: PlanAccountService;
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
        EnergyModule,
        BillingModule,
      ],
    })
      .overrideProvider(PaymentGateway)
      .useValue(gateway)
      .overrideProvider(MailQueue)
      .useValue(mail)
      .compile();
    source = moduleRef.get(DataSource);
    energy = moduleRef.get(EnergyService);
    accounts = moduleRef.get(PlanAccountService);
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

  it('stops a free account at 20 energy and warns on the way down', async () => {
    await source.getRepository(EnergyUsage).save({
      userId: user.id,
      period: cycleOf(user),
      spent: PLAN_LIMITS.free.energyPerMonth - 3,
    });

    expect(await energy.spend(user)).toMatchObject({
      allowed: true,
      remaining: 2,
      notice: 'low',
    });
    expect(await energy.spend(user)).toMatchObject({ notice: null });
    expect(await energy.spend(user)).toMatchObject({
      remaining: 0,
      notice: 'last',
    });
    expect(await energy.spend(user)).toMatchObject({
      allowed: false,
      tier: 'free',
    });
    expect(await energy.summary(user)).toMatchObject({
      limit: 20,
      spent: 20,
      remaining: 0,
    });
  });

  it('stops a paid account too, instead of falling back to a cheaper model', async () => {
    user.plan = 'pro';
    user.planExpiresAt = new Date(Date.now() + 86_400_000);
    await source.getRepository(User).save(user);
    await source.getRepository(EnergyUsage).save({
      userId: user.id,
      period: cycleOf(user),
      spent: PLAN_LIMITS.pro.energyPerMonth,
    });

    expect(await energy.spend(user)).toMatchObject({
      allowed: false,
      tier: 'pro',
    });

    // Moving up to Max lifts the ceiling on what was already spent.
    user.plan = 'max';
    await source.getRepository(User).save(user);
    expect(await energy.spend(user)).toMatchObject({
      allowed: true,
      remaining:
        PLAN_LIMITS.max.energyPerMonth - PLAN_LIMITS.pro.energyPerMonth - 1,
    });
  });

  it('rolls energy back with a failed turn', async () => {
    await expect(
      inTransaction(source, async () => {
        await energy.spend(user);
        throw new Error('reply was not persisted');
      }),
    ).rejects.toThrow('reply was not persisted');
    expect((await energy.summary(user)).spent).toBe(0);
  });

  it('refills a month after the cycle started, not on the 1st', async () => {
    // Signed up on the 20th: the cycle turns over on the 20th, whatever the
    // calendar month is doing.
    user.energyAnchorAt = new Date('2026-08-20T03:00:00.000Z');
    await source.getRepository(User).save(user);
    await source.getRepository(EnergyUsage).save({
      userId: user.id,
      period: cycleOf(user),
      spent: PLAN_LIMITS.free.energyPerMonth,
    });
    const nextCycle = new Date(`${energyCycle(user).refillsOn}T12:00:00Z`);

    expect(energyCycle(user).refillsOn.slice(-2)).toBe('20');
    expect((await energy.spend(user)).allowed).toBe(false);
    expect((await energy.spend(user, nextCycle)).allowed).toBe(true);
  });

  it('refills the moment a paid period is activated', async () => {
    await source.getRepository(EnergyUsage).save({
      userId: user.id,
      period: cycleOf(user),
      spent: PLAN_LIMITS.free.energyPerMonth,
    });
    expect((await energy.spend(user)).allowed).toBe(false);

    const payment = await billing.checkout(
      user,
      'pro_monthly',
      'QRIS2',
      randomUUID(),
    );
    gateway.current = { ...gateway.current, status: 'PAID' };
    await billing.refresh(user.id, payment.id);

    // Paying starts a new cycle today, so the tank is full again — and the
    // energy spent on Free does not follow the user into it.
    const paid = await source
      .getRepository(User)
      .findOneByOrFail({ id: user.id });
    expect(await energy.summary(paid)).toMatchObject({
      tier: 'pro',
      spent: 0,
      remaining: PLAN_LIMITS.pro.energyPerMonth,
    });
    expect(energyCycle(paid).period).toBe(
      new Intl.DateTimeFormat('en-CA', { timeZone: paid.timezone }).format(
        new Date(),
      ),
    );
  });

  it('never spends the same last unit twice under concurrent turns', async () => {
    await source.getRepository(EnergyUsage).save({
      userId: user.id,
      period: cycleOf(user),
      spent: PLAN_LIMITS.free.energyPerMonth - 1,
    });

    const results = await Promise.all([
      energy.spend(user),
      energy.spend(user),
      energy.spend(user),
    ]);

    expect(results.filter((result) => result.allowed)).toHaveLength(1);
    expect((await energy.summary(user)).spent).toBe(
      PLAN_LIMITS.free.energyPerMonth,
    );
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

  it('lets a Free user top up after exhausting the base allowance and spend the extra balance exactly once', async () => {
    expect(user.plan).toBe('free');
    for (let index = 0; index < 20; index++) {
      expect((await energy.spend(user)).allowed).toBe(true);
    }
    expect((await energy.spend(user)).allowed).toBe(false);
    await expect(
      billing.checkoutEnergy(user, 99, 'QRIS2', randomUUID()),
    ).rejects.toThrow('Minimal');
    const requestKey = randomUUID();
    const payment = await billing.checkoutEnergy(
      user,
      100,
      'QRIS2',
      requestKey,
    );
    const duplicate = await billing.checkoutEnergy(
      user,
      100,
      'QRIS2',
      requestKey,
    );
    expect(duplicate.id).toBe(payment.id);
    expect(payment.amountIdr).toBe(10000);
    expect(gateway.lastOrder?.item.sku).toBe('SATSY-ENERGY-100');
    gateway.current = { ...gateway.current, status: 'PAID' };
    await billing.refresh(user.id, payment.id);
    await billing.refresh(user.id, payment.id);
    expect(await energy.summary(user)).toMatchObject({
      limit: 120,
      purchased: 100,
      remaining: 100,
    });
    expect(
      (await source.getRepository(User).findOneByOrFail({ id: user.id })).plan,
    ).toBe('free');
    expect(await energy.spend(user)).toMatchObject({
      allowed: true,
      remaining: 99,
    });
    const nextCycle = new Date(`${energyCycle(user).refillsOn}T12:00:00Z`);
    expect(await energy.summary(user, nextCycle)).toMatchObject({
      limit: 20,
      purchased: 0,
      remaining: 20,
    });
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
    expect(summary.energy).toMatchObject({ tier: 'pro', limit: 300 });
    expect(summary.storage).toEqual({
      usedBytes: 0,
      limitBytes: PLAN_LIMITS.pro.storageBytes,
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
    await accounts.withUser(user.id, async () => undefined);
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
