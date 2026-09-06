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
  PRO_AI_TURNS,
  TRIAL_AI_TURNS,
  UsageService,
  usagePeriod,
} from '../src/modules/usage/usage.service.js';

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
      period: usagePeriod(),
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
        { userId: user.id, period: usagePeriod() },
        { aiTurns: PRO_AI_TURNS },
      );
    expect(await usage.consumeTurn(user)).toMatchObject({
      allowed: true,
      cheap: true,
      notify: true,
    });
    expect((await usage.consumeTurn(user)).notify).toBe(false);
  });

  it('rolls usage back with a failed turn and enforces capture quota', async () => {
    await expect(
      inTransaction(source, async () => {
        await usage.consumeTurn(user);
        throw new Error('reply was not persisted');
      }),
    ).rejects.toThrow('reply was not persisted');
    expect((await usage.summary(user)).aiTurns).toBe(0);

    await source.getRepository(UsageCounter).save({
      userId: user.id,
      period: usagePeriod(),
      aiTurns: 0,
      trialAiTurns: 0,
      captures: 20,
      sttSeconds: 0,
    });
    expect(await usage.consumeCapture(user)).toBe(false);

    user.plan = 'pro';
    user.planExpiresAt = new Date(Date.now() + 86_400_000);
    await source.getRepository(User).save(user);
    expect(await usage.consumeCapture(user)).toBe(true);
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
