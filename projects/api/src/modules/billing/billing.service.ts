import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { DataSource, IsNull, Not } from 'typeorm';
import {
  Attachment,
  Payment,
  Subscription,
  tierOfBillingPlan,
  type BillingPlan,
  type User,
} from '../../database/entities/index.js';
import { UsageService } from '../usage/usage.service.js';
import { planTier } from '../users/plan.js';
import { storagePurgeDate } from '../storage-retention/storage-retention.policy.js';
import { PaymentGateway, type GatewayStatus } from './payment-gateway.js';
/**
 * F11 §2. The yearly prices are the monthly ones less roughly 28%, which is
 * the discount the plans have always advertised — Rp249.000 against
 * Rp348.000, and Rp419.000 against Rp588.000.
 *
 * These are list prices only. What a subscriber actually renews at is
 * `subscriptions.price_idr`, written when they first paid, which is what
 * makes "price locked forever" (F11 §5) a promise the code can keep.
 */
export const BILLING_PRICES = {
  pro_monthly: 29000,
  pro_yearly: 249000,
  max_monthly: 49000,
  max_yearly: 419000,
} as const;
/** Clamp Jan 31 -> Feb 28 rather than overflowing into March. */
export function extendPeriod(from: Date, plan: BillingPlan): Date {
  const next = new Date(from);
  const day = next.getUTCDate();
  next.setUTCDate(1);
  next.setUTCMonth(next.getUTCMonth() + (plan.endsWith('_yearly') ? 12 : 1));
  const last = new Date(
    Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0),
  ).getUTCDate();
  next.setUTCDate(Math.min(day, last));
  return next;
}
@Injectable()
export class BillingService {
  constructor(
    private readonly source: DataSource,
    private readonly usage: UsageService,
    private readonly gateway: PaymentGateway,
  ) {}
  async summary(user: User) {
    return this.usage.withUser(user.id, async (current, manager) => {
      const subscriptions = manager.getRepository(Subscription);
      const subscription = await subscriptions.findOneBy({ userId: user.id });
      if (subscription) {
        const now = new Date();
        const status =
          subscription.currentPeriodEnd > now
            ? 'active'
            : new Date(subscription.currentPeriodEnd.getTime() + 3 * 86400000) >
                now
              ? 'past_due'
              : 'expired';
        if (subscription.status !== status) {
          subscription.status = status;
          await subscriptions.save(subscription);
        }
      }
      return {
        configured: this.gateway.configured,
        prices: BILLING_PRICES,
        subscription,
        storagePurgeAt: current.storagePurgeAt?.toISOString() ?? null,
        usage: await this.usage.summary(current),
      };
    });
  }
  async checkout(user: User, plan: BillingPlan, requestKey: string) {
    if (!this.gateway.configured)
      throw new ServiceUnavailableException('Pembayaran belum dikonfigurasi.');
    const runner = this.source.createQueryRunner();
    await runner.connect();
    const key = `billing:${user.id}:${requestKey}`;
    try {
      await runner.query('SELECT pg_advisory_lock(hashtextextended($1,0))', [
        key,
      ]);
      return await this.checkoutLocked(user, plan, requestKey);
    } finally {
      try {
        await runner.query(
          'SELECT pg_advisory_unlock(hashtextextended($1,0))',
          [key],
        );
      } finally {
        await runner.release();
      }
    }
  }

  /**
   * Local development path. It is unavailable as soon as a real payment
   * gateway is configured, so test controls can never bypass production billing.
   */
  async testPlan(
    user: User,
    tier: 'free' | 'pro' | 'max',
    period: 'monthly' | 'yearly' = 'monthly',
  ) {
    if (this.gateway.configured) {
      throw new ServiceUnavailableException(
        'Gunakan pembayaran untuk mengubah paket.',
      );
    }

    return this.usage.withUser(user.id, async (current, manager) => {
      const subscriptions = manager.getRepository(Subscription);
      const existing = await subscriptions.findOneBy({ userId: current.id });
      const now = new Date();

      if (tier === 'free') {
        const hasStoredFiles = await manager.getRepository(Attachment).exists({
          where: { userId: current.id, storageKey: Not(IsNull()) },
          withDeleted: true,
        });
        const storagePurgeAt = hasStoredFiles ? storagePurgeDate(now) : null;
        if (existing) {
          Object.assign(existing, {
            status: 'expired' as const,
            currentPeriodEnd: new Date(now.getTime() - 4 * 86_400_000),
          });
          await subscriptions.save(existing);
        }
        await manager.update(
          'users',
          { id: current.id },
          {
            plan: 'free',
            planExpiresAt: null,
            storagePurgeAt,
            storagePurgeWarnedAt: null,
            storagePurgeFinalWarningAt: null,
          },
        );

        return {
          plan: 'free' as const,
          planExpiresAt: null,
          storagePurgeAt: storagePurgeAt?.toISOString() ?? null,
        };
      }

      const billingPlan: BillingPlan = `${tier}_${period}`;
      const subscription = existing ?? subscriptions.create();
      const end = extendPeriod(now, billingPlan);
      Object.assign(subscription, {
        userId: current.id,
        plan: billingPlan,
        status: 'active' as const,
        priceIdr: BILLING_PRICES[billingPlan],
        currentPeriodStart: now,
        currentPeriodEnd: end,
        gateway: 'test',
      });
      await subscriptions.save(subscription);
      await manager.update(
        'users',
        { id: current.id },
        {
          plan: tier,
          planExpiresAt: end,
          storagePurgeAt: null,
          storagePurgeWarnedAt: null,
          storagePurgeFinalWarningAt: null,
        },
      );

      return { plan: tier, planExpiresAt: end.toISOString() };
    });
  }
  private async checkoutLocked(
    user: User,
    plan: BillingPlan,
    requestKey: string,
  ) {
    const payment = await this.usage.withUser(
      user.id,
      async (current, manager) => {
        const repo = manager.getRepository(Payment);
        const previous = await repo.findOneBy({
          userId: current.id,
          requestKey,
        });
        if (previous) {
          if (previous.plan !== plan)
            throw new ConflictException(
              'Kunci checkout sudah dipakai untuk paket lain.',
            );
          return previous;
        }
        const subscription = await manager
          .getRepository(Subscription)
          .findOneBy({ userId: current.id });
        return repo.save(
          repo.create({
            userId: current.id,
            requestKey,
            plan,
            amountIdr:
              subscription?.plan === plan
                ? subscription.priceIdr
                : BILLING_PRICES[plan],
            gatewayOrderId: 'satsy-' + randomUUID(),
            expiresAt: new Date(Date.now() + 15 * 60000),
          }),
        );
      },
    );
    if (payment.status !== 'pending') return payment;
    if (payment.expiresAt <= new Date()) {
      await this.source
        .getRepository(Payment)
        .update(
          { id: payment.id, userId: user.id, status: 'pending' },
          { status: 'expired' },
        );
      return this.source
        .getRepository(Payment)
        .findOneByOrFail({ id: payment.id, userId: user.id });
    }
    if (payment.qrUrl) return payment;
    const status = await this.gateway.charge(
      payment.gatewayOrderId,
      payment.amountIdr,
      { name: user.displayName?.trim() || 'Pengguna satsy', email: user.email },
      payment.expiresAt,
    );
    return this.apply(payment, status);
  }
  async history(userId: string) {
    return this.source
      .getRepository(Payment)
      .find({ where: { userId }, order: { createdAt: 'DESC' }, take: 50 });
  }
  async refresh(userId: string, id: string) {
    const payment = await this.source
      .getRepository(Payment)
      .findOneBy({ id, userId });
    if (!payment) throw new NotFoundException('Pembayaran tidak ditemukan.');
    if (!payment.gatewayReference) return payment;
    const status = await this.gateway.status(payment.gatewayReference);
    return status ? this.apply(payment, status) : payment;
  }
  async webhook(
    payload: Record<string, unknown>,
    rawBody: Buffer | undefined,
    signature: string | undefined,
    event: string | undefined,
  ) {
    if (
      event !== 'payment_status' ||
      !rawBody ||
      !signature ||
      !this.gateway.verifyCallback(rawBody, signature)
    )
      throw new UnauthorizedException('Signature pembayaran tidak valid.');
    const payment = await this.source
      .getRepository(Payment)
      .findOneBy({ gatewayOrderId: String(payload.merchant_ref) });
    if (!payment) throw new NotFoundException('Pembayaran tidak ditemukan.');
    if (
      String(payload.reference) !== payment.gatewayReference ||
      Number(payload.total_amount) !== payment.amountIdr ||
      Number(payload.is_closed_payment) !== 1
    )
      throw new BadRequestException('Detail pembayaran tidak cocok.');
    await this.refresh(payment.userId, payment.id);
    return { success: true };
  }
  private async apply(
    payment: Payment,
    status: GatewayStatus,
  ): Promise<Payment> {
    if (
      status.merchantRef !== payment.gatewayOrderId ||
      status.amount !== payment.amountIdr
    )
      throw new BadRequestException('Detail pembayaran tidak cocok.');
    return this.usage.withUser(payment.userId, async (user, manager) => {
      const repo = manager.getRepository(Payment);
      const current = await repo.findOneByOrFail({
        id: payment.id,
        userId: user.id,
      });
      if (current.paidAt) return current;
      current.gatewayReference = status.reference;
      current.method = status.method.toLowerCase();
      if (status.status === 'PAID') {
        const subscriptions = manager.getRepository(Subscription);
        const old = await subscriptions.findOneBy({ userId: user.id });
        const now = new Date();
        const tier = tierOfBillingPlan(current.plan);
        const active = planTier(user, now);

        // A renewal of what they already have extends the period they are in.
        // A move to a different tier starts now instead: paying for Max and
        // being told it begins in three weeks is not what anyone bought.
        const start =
          user.planExpiresAt && active === tier ? user.planExpiresAt : now;
        const end = extendPeriod(start, current.plan);
        const subscription = old ?? subscriptions.create();
        Object.assign(subscription, {
          userId: user.id,
          plan: current.plan,
          status: 'active',
          priceIdr: current.amountIdr,
          currentPeriodStart: start,
          currentPeriodEnd: end,
        });
        const sub = await subscriptions.save(subscription);
        await manager.update(
          'users',
          { id: user.id },
          {
            plan: tier,
            planExpiresAt: end,
            storagePurgeAt: null,
            storagePurgeWarnedAt: null,
            storagePurgeFinalWarningAt: null,
          },
        );
        current.subscriptionId = sub.id;
        current.status = 'paid';
        current.paidAt = now;
      } else if (status.status === 'EXPIRED') current.status = 'expired';
      else if (status.status === 'REFUND') current.status = 'refunded';
      else if (status.status === 'FAILED') current.status = 'failed';
      if (status.qrUrl?.startsWith('https://')) current.qrUrl = status.qrUrl;
      return repo.save(current);
    });
  }
}
