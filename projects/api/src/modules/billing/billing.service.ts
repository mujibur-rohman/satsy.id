import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource, MoreThan } from 'typeorm';
import type { SessionConfig } from '../../config/configuration.js';
import {
  EnergyUsage,
  Payment,
  Subscription,
  tierOfBillingPlan,
  type BillingPlan,
  type User,
} from '../../database/entities/index.js';
import { mailMessage } from '../mail/mail-job.js';
import { MailQueue } from '../mail/mail-queue.service.js';
import {
  paymentPendingEmail,
  paymentReceivedEmail,
  planCanceledEmail,
} from '../mail/templates/satsy-emails.js';
import { EnergyService, energyCycle } from '../energy/energy.service.js';
import { PlanAccountService } from '../energy/plan-account.service.js';
import { planTier, storageLimitBytes } from '../users/plan.js';
import {
  freePlanPurgeDate,
  storageUsedBytes,
} from '../storage-retention/storage-usage.js';
import {
  PaymentGateway,
  type GatewayChannel,
  type GatewayStatus,
  type PaymentGroup,
} from './payment-gateway.js';
/**
 * F11 §2. Small yearly is Rp150.000 against Rp180.000 monthly; Pro and Max
 * keep their existing yearly prices.
 *
 * These are list prices only. What a subscriber actually renews at is
 * `subscriptions.price_idr`, written when they first paid, which is what
 * makes "price locked forever" (F11 §5) a promise the code can keep.
 */
export const BILLING_PRICES = {
  small_monthly: 15000,
  small_yearly: 150000,
  pro_monthly: 29000,
  pro_yearly: 249000,
  max_monthly: 49000,
  max_yearly: 419000,
} as const;
/**
 * How long a payment code stays payable. A QR is scanned on the spot (F11 §3
 * promises 15 minutes); a bank transfer or a trip to a minimarket is not.
 */
const PAYABLE_FOR_MS: Record<PaymentGroup, number> = {
  qris: 15 * 60_000,
  ewallet: 60 * 60_000,
  virtual_account: 24 * 60 * 60_000,
  retail: 24 * 60 * 60_000,
};

/**
 * A pending code this close to expiring is not handed out again: nobody can
 * open a banking app and pay within it.
 */
const REUSE_MARGIN_MS = 3 * 60_000;

/**
 * Groups whose code is paid away from the checkout page, often hours later.
 * A QR or e-wallet prompt is paid on the spot and gets no email.
 */
const EMAILED_WHILE_PENDING: ReadonlySet<PaymentGroup> = new Set([
  'virtual_account',
  'retail',
]);

/** An upgrade is billed in whole thousands, rounded up, and never below one. */
const UPGRADE_STEP_IDR = 1000;

const PLAN_LABEL: Record<BillingPlan, string> = {
  small_monthly: 'Small Bulanan',
  small_yearly: 'Small Tahunan',
  pro_monthly: 'Pro Bulanan',
  pro_yearly: 'Pro Tahunan',
  max_monthly: 'Max Bulanan',
  max_yearly: 'Max Tahunan',
};

/** What the dashboard is shown of a payment. Internal keys stay out. */
export function paymentView(payment: Payment, now = new Date()) {
  return {
    id: payment.id,
    plan: payment.plan,
    kind: payment.kind,
    energyUnits: payment.energyUnits,
    amountIdr: payment.amountIdr,
    // The row is only rewritten when someone touches it; a code that ran out
    // unseen still reads as expired.
    status:
      payment.status === 'pending' && payment.expiresAt <= now
        ? ('expired' as const)
        : payment.status,
    method: payment.method,
    paymentName: payment.paymentName,
    qrUrl: payment.qrUrl,
    payCode: payment.payCode,
    checkoutUrl: payment.checkoutUrl,
    instructions: payment.instructions ?? [],
    invoice: payment.gatewayOrderId,
    reference: payment.gatewayReference,
    expiresAt: payment.expiresAt.toISOString(),
    paidAt: payment.paidAt?.toISOString() ?? null,
    createdAt: payment.createdAt.toISOString(),
  };
}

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
export interface UpgradeQuote {
  plan: BillingPlan;
  amountIdr: number;
  /** Unchanged by the upgrade: Max runs until the date Pro was paid to. */
  activeUntil: Date;
}

/**
 * F11 §8: Pro moves to Max without starting a new period. The price is the
 * gap between Max's list price and what this subscriber locked Pro at, for the
 * share of a cycle still left. `left` can exceed one cycle when someone renewed
 * early, and then they pay the gap for every cycle they hold.
 *
 * Only within the same period length: going monthly to yearly is a purchase.
 */
export function upgradeQuote(
  user: Pick<User, 'plan' | 'planExpiresAt'>,
  subscription: Subscription | null,
  now = new Date(),
): UpgradeQuote | null {
  if (user.plan !== 'pro' || !user.planExpiresAt) return null;
  if (!subscription?.plan.startsWith('pro_')) return null;
  const left = user.planExpiresAt.getTime() - now.getTime();
  // Too little time to pay: the code would expire with the plan it upgrades.
  if (left < PAYABLE_FOR_MS.qris) return null;
  const cycle =
    subscription.currentPeriodEnd.getTime() -
    subscription.currentPeriodStart.getTime();
  if (cycle <= 0) return null;
  const plan: BillingPlan =
    subscription.plan === 'pro_yearly' ? 'max_yearly' : 'max_monthly';
  const gap = Math.max(0, BILLING_PRICES[plan] - subscription.priceIdr);
  const amountIdr = Math.max(
    UPGRADE_STEP_IDR,
    Math.ceil((gap * left) / cycle / UPGRADE_STEP_IDR) * UPGRADE_STEP_IDR,
  );
  return { plan, amountIdr, activeUntil: user.planExpiresAt };
}

@Injectable()
export class BillingService {
  private readonly logger = new Logger(BillingService.name);
  private readonly webAppUrl: string;

  constructor(
    private readonly source: DataSource,
    private readonly accounts: PlanAccountService,
    private readonly energy: EnergyService,
    private readonly gateway: PaymentGateway,
    private readonly mail: MailQueue,
    config: ConfigService,
  ) {
    this.webAppUrl = config.getOrThrow<SessionConfig>('session').webAppUrl;
  }
  async summary(user: User) {
    return this.accounts.withUser(user.id, async (current, manager) => {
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
      const upgrade = upgradeQuote(current, subscription);
      return {
        configured: this.gateway.configured,
        prices: BILLING_PRICES,
        subscription: subscription && {
          ...subscription,
          cancelAtPeriodEnd: Boolean(current.planCanceledAt),
        },
        upgrade: upgrade && {
          ...upgrade,
          activeUntil: upgrade.activeUntil.toISOString(),
        },
        storagePurgeAt: current.storagePurgeAt?.toISOString() ?? null,
        energy: await this.energy.summary(current),
        storage: {
          usedBytes: await storageUsedBytes(manager, current.id),
          limitBytes: storageLimitBytes(current),
        },
      };
    });
  }
  /**
   * No refund: the plan runs to `planExpiresAt` and then drops to free with no
   * grace. Paying for the plan again, or `resume`, takes the cancellation back.
   */
  async cancel(user: User) {
    let canceled: { user: User; endsAt: Date } | null = null;
    const result = await this.accounts.withUser(
      user.id,
      async (current, manager) => {
        const now = new Date();
        if (
          (current.plan !== 'small' &&
            current.plan !== 'pro' &&
            current.plan !== 'max') ||
          !current.planExpiresAt ||
          current.planExpiresAt <= now
        )
          throw new BadRequestException(
            'Tidak ada langganan aktif yang bisa dibatalkan.',
          );
        const canceledAt = current.planCanceledAt ?? now;
        if (!current.planCanceledAt) {
          await manager.update(
            'users',
            { id: current.id },
            { planCanceledAt: canceledAt },
          );
          canceled = { user: current, endsAt: current.planExpiresAt };
        }
        return {
          planExpiresAt: current.planExpiresAt.toISOString(),
          planCanceledAt: canceledAt.toISOString(),
        };
      },
    );
    if (canceled) await this.sendCancellation(canceled, result.planCanceledAt);
    return result;
  }

  async resume(user: User) {
    return this.accounts.withUser(user.id, async (current, manager) => {
      if (!current.planExpiresAt || current.planExpiresAt <= new Date())
        throw new BadRequestException(
          'Paket ini sudah berakhir. Perpanjang untuk memakainya lagi.',
        );
      if (current.planCanceledAt)
        await manager.update(
          'users',
          { id: current.id },
          { planCanceledAt: null },
        );
      return {
        planExpiresAt: current.planExpiresAt.toISOString(),
        planCanceledAt: null,
      };
    });
  }

  /** Active gateway channels. Empty while payments are not configured. */
  async channels(): Promise<GatewayChannel[]> {
    return this.gateway.configured ? this.gateway.channels() : [];
  }

  async checkout(
    user: User,
    plan: BillingPlan,
    method: string,
    requestKey: string,
  ) {
    if (!this.gateway.configured)
      throw new ServiceUnavailableException('Pembayaran belum dikonfigurasi.');
    const channel = (await this.gateway.channels()).find(
      (candidate) => candidate.code === method,
    );
    if (!channel)
      throw new BadRequestException(
        'Metode pembayaran ini tidak tersedia. Pilih metode lain.',
      );
    const runner = this.source.createQueryRunner();
    await runner.connect();
    // Per user, not per request key: two tabs checking out at once must not
    // each create a payable code for the same plan.
    const key = `billing:${user.id}`;
    try {
      await runner.query('SELECT pg_advisory_lock(hashtextextended($1,0))', [
        key,
      ]);
      return await this.checkoutLocked(user, plan, channel, requestKey);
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

  /** A top-up belongs to the energy cycle in which checkout began. */
  async checkoutEnergy(
    user: User,
    units: number,
    method: string,
    requestKey: string,
  ) {
    if (!Number.isSafeInteger(units) || units < 100 || units > 100000)
      throw new BadRequestException('Minimal pembelian 100 energy (Rp10.000).');
    if (!this.gateway.configured)
      throw new ServiceUnavailableException('Pembayaran belum dikonfigurasi.');
    const channel = (await this.gateway.channels()).find(
      (candidate) => candidate.code === method,
    );
    if (!channel)
      throw new BadRequestException('Metode pembayaran tidak tersedia.');
    const amountIdr = units * 100;
    if (
      (channel.minAmount && amountIdr < channel.minAmount) ||
      (channel.maxAmount && amountIdr > channel.maxAmount)
    )
      throw new BadRequestException(
        `${channel.name} tidak bisa dipakai untuk nominal ini.`,
      );

    const runner = this.source.createQueryRunner();
    await runner.connect();
    const key = `billing:${user.id}`;
    try {
      await runner.query('SELECT pg_advisory_lock(hashtextextended($1,0))', [
        key,
      ]);
      const payment = await this.accounts.withUser(
        user.id,
        async (current, manager) => {
          const repo = manager.getRepository(Payment);
          const previous = await repo.findOneBy({
            userId: current.id,
            requestKey,
          });
          if (previous) {
            if (
              previous.kind !== 'energy' ||
              previous.energyUnits !== units ||
              previous.method !== method.toLowerCase()
            )
              throw new ConflictException(
                'Kunci checkout sudah dipakai untuk pembelian lain.',
              );
            return previous;
          }
          const period = energyCycle(current).period;
          const open = await repo.findOne({
            where: {
              userId: current.id,
              kind: 'energy',
              energyUnits: units,
              energyPeriod: period,
              amountIdr,
              method: method.toLowerCase(),
              status: 'pending',
              expiresAt: MoreThan(new Date(Date.now() + REUSE_MARGIN_MS)),
            },
            order: { createdAt: 'DESC' },
          });
          if (open) return open;
          const plan: BillingPlan =
            planTier(current) === 'max'
              ? 'max_monthly'
              : planTier(current) === 'small'
                ? 'small_monthly'
                : 'pro_monthly';
          return repo.save(
            repo.create({
              userId: current.id,
              requestKey,
              plan,
              kind: 'energy',
              energyUnits: units,
              energyPeriod: period,
              amountIdr,
              method: method.toLowerCase(),
              paymentName: channel.name,
              gatewayOrderId: 'satsy-' + randomUUID(),
              expiresAt: new Date(Date.now() + PAYABLE_FOR_MS[channel.group]),
            }),
          );
        },
      );
      if (payment.status !== 'pending' || payment.gatewayReference)
        return payment;
      const status = await this.gateway.charge({
        merchantRef: payment.gatewayOrderId,
        amount: payment.amountIdr,
        method: channel.code,
        item: { sku: `SATSY-ENERGY-${units}`, name: `${units} energy satsy` },
        customer: {
          name: user.displayName?.trim() || 'Pengguna satsy',
          email: user.email,
        },
        expiresAt: payment.expiresAt,
        returnUrl: new URL(
          `/checkout/${payment.id}`,
          this.webAppUrl,
        ).toString(),
      });
      return this.apply(payment, status);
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
    tier: 'free' | 'small' | 'pro' | 'max',
    period: 'monthly' | 'yearly' = 'monthly',
  ) {
    if (this.gateway.configured) {
      throw new ServiceUnavailableException(
        'Gunakan pembayaran untuk mengubah paket.',
      );
    }

    return this.accounts.withUser(user.id, async (current, manager) => {
      const subscriptions = manager.getRepository(Subscription);
      const existing = await subscriptions.findOneBy({ userId: current.id });
      const now = new Date();

      if (tier === 'free') {
        const storagePurgeAt = await freePlanPurgeDate(
          manager,
          current.id,
          now,
        );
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
            planCanceledAt: null,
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
      // Mirrors a paid upgrade, so test mode shows the period staying put.
      const upgrade = upgradeQuote(current, existing, now);
      if (existing && upgrade?.plan === billingPlan) {
        Object.assign(existing, {
          plan: billingPlan,
          priceIdr: BILLING_PRICES[billingPlan],
        });
        await subscriptions.save(existing);
        await manager.update('users', { id: current.id }, { plan: tier });
        return {
          plan: tier,
          planExpiresAt: upgrade.activeUntil.toISOString(),
        };
      }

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
          planCanceledAt: null,
          // A new period is a new energy cycle, counted from its first day.
          energyAnchorAt: now,
          storagePurgeAt: null,
          storagePurgeWarnedAt: null,
          storagePurgeFinalWarningAt: null,
        },
      );
      await this.energy.startCycle(manager, current, now);

      return { plan: tier, planExpiresAt: end.toISOString() };
    });
  }
  private async checkoutLocked(
    user: User,
    plan: BillingPlan,
    channel: GatewayChannel,
    requestKey: string,
  ) {
    const method = channel.code.toLowerCase();
    const payment = await this.accounts.withUser(
      user.id,
      async (current, manager) => {
        const repo = manager.getRepository(Payment);
        const previous = await repo.findOneBy({
          userId: current.id,
          requestKey,
        });
        if (previous) {
          if (previous.plan !== plan || previous.method !== method)
            throw new ConflictException(
              'Kunci checkout sudah dipakai untuk paket lain.',
            );
          return previous;
        }
        const subscription = await manager
          .getRepository(Subscription)
          .findOneBy({ userId: current.id });
        // Pro buying Max for the same period length is an upgrade: the days
        // left, not a new period. Decided here, never by the client.
        const upgrade = upgradeQuote(current, subscription);
        const kind = upgrade?.plan === plan ? 'upgrade' : 'purchase';
        const amountIdr =
          kind === 'upgrade'
            ? upgrade!.amountIdr
            : subscription?.plan === plan
              ? subscription.priceIdr
              : BILLING_PRICES[plan];
        // F11 §8: someone who presses pay again, or reloads the checkout, gets
        // the code they already have instead of a second one to pay. An
        // upgrade's price shrinks by the day, so only a code at today's price.
        const open = await repo.findOne({
          where: {
            userId: current.id,
            plan,
            kind,
            amountIdr,
            method,
            status: 'pending',
            expiresAt: MoreThan(new Date(Date.now() + REUSE_MARGIN_MS)),
          },
          order: { createdAt: 'DESC' },
        });
        if (open) return open;
        if (
          (channel.minAmount && amountIdr < channel.minAmount) ||
          (channel.maxAmount && amountIdr > channel.maxAmount)
        )
          throw new BadRequestException(
            `${channel.name} tidak bisa dipakai untuk nominal ini. Pilih metode lain.`,
          );
        return repo.save(
          repo.create({
            userId: current.id,
            requestKey,
            plan,
            kind,
            amountIdr,
            method,
            paymentName: channel.name,
            gatewayOrderId: 'satsy-' + randomUUID(),
            // An upgrade paid after Pro ended would buy nothing.
            expiresAt: new Date(
              Math.min(
                Date.now() + PAYABLE_FOR_MS[channel.group],
                upgrade && kind === 'upgrade'
                  ? upgrade.activeUntil.getTime()
                  : Infinity,
              ),
            ),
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
    if (payment.gatewayReference) return payment;
    const status = await this.gateway.charge({
      merchantRef: payment.gatewayOrderId,
      amount: payment.amountIdr,
      method: channel.code,
      item: {
        sku: `SATSY-${plan.toUpperCase().replace('_', '-')}`,
        name:
          payment.kind === 'upgrade'
            ? `Upgrade satsy ke ${PLAN_LABEL[plan]}`
            : `Langganan satsy ${PLAN_LABEL[plan]}`,
      },
      customer: {
        name: user.displayName?.trim() || 'Pengguna satsy',
        email: user.email,
      },
      expiresAt: payment.expiresAt,
      returnUrl: new URL(`/checkout/${payment.id}`, this.webAppUrl).toString(),
    });
    const saved = await this.apply(payment, status);
    if (EMAILED_WHILE_PENDING.has(channel.group))
      await this.sendPending(user, saved);
    return saved;
  }

  async history(userId: string) {
    return this.source
      .getRepository(Payment)
      .find({ where: { userId }, order: { createdAt: 'DESC' }, take: 50 });
  }

  async payment(userId: string, id: string) {
    const payment = await this.source
      .getRepository(Payment)
      .findOneBy({ id, userId });
    if (!payment) throw new NotFoundException('Pembayaran tidak ditemukan.');
    return payment;
  }

  async refresh(userId: string, id: string) {
    const payment = await this.payment(userId, id);
    if (!payment.gatewayReference || payment.paidAt) return payment;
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
    const reference = String(payload.reference);
    if (
      (payment.gatewayReference && reference !== payment.gatewayReference) ||
      Number(payload.total_amount) - (Number(payload.fee_customer) || 0) !==
        payment.amountIdr ||
      Number(payload.is_closed_payment) !== 1
    )
      throw new BadRequestException('Detail pembayaran tidak cocok.');
    // F11 §10: the callback only says "look again". The status that activates
    // a plan is the one read back from Tripay, which `apply` checks against
    // this payment's own invoice and amount. That also covers a charge whose
    // response never arrived, so the row has no reference yet.
    const status = await this.gateway.status(reference);
    if (!status) throw new NotFoundException('Pembayaran tidak ditemukan.');
    await this.apply(payment, status);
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
    let receipt: { user: User; activeUntil: Date } | null = null;
    const saved = await this.accounts.withUser(
      payment.userId,
      async (user, manager) => {
        const repo = manager.getRepository(Payment);
        const current = await repo.findOneByOrFail({
          id: payment.id,
          userId: user.id,
        });
        if (current.paidAt) return current;
        current.gatewayReference = status.reference;
        current.method = status.method.toLowerCase();
        // The transaction list Tripay recovers from carries less than the
        // create response; what is already stored is not blanked by it.
        current.paymentName = status.paymentName ?? current.paymentName;
        current.qrUrl = status.qrUrl ?? current.qrUrl;
        current.payCode = status.payCode ?? current.payCode;
        current.checkoutUrl = status.checkoutUrl ?? current.checkoutUrl;
        current.instructions = status.instructions ?? current.instructions;
        if (status.status === 'PAID' && current.kind === 'energy') {
          if (!current.energyUnits || !current.energyPeriod)
            throw new BadRequestException(
              'Detail pembelian energy tidak lengkap.',
            );
          // The unique payment row and user lock make webhook retries idempotent.
          await manager.query(
            `INSERT INTO energy_usage(user_id, period, spent, purchased)
             VALUES($1, $2, 0, $3)
             ON CONFLICT(user_id, period) DO UPDATE
             SET purchased = energy_usage.purchased + EXCLUDED.purchased`,
            [user.id, energyCycle(user).period, current.energyUnits],
          );
          current.status = 'paid';
          current.paidAt = new Date();
        } else if (status.status === 'PAID' && current.kind === 'upgrade') {
          const subscriptions = manager.getRepository(Subscription);
          const old = await subscriptions.findOneBy({ userId: user.id });
          const now = new Date();
          const from = current.plan.replace('max_', 'pro_');
          if (
            old?.plan === from &&
            user.plan === 'pro' &&
            planTier(user, now) === 'pro' &&
            user.planExpiresAt
          ) {
            old.plan = current.plan;
            old.priceIdr = BILLING_PRICES[current.plan];
            await subscriptions.save(old);
            await manager.update('users', { id: user.id }, { plan: 'max' });
            current.subscriptionId = old.id;
            receipt = { user, activeUntil: user.planExpiresAt };
          } else {
            // Paid for an upgrade the account can no longer take (it lapsed, or
            // is already Max). F11 §8: refunds are manual in phase 1.
            this.logger.error(
              `Upgrade payment ${current.id} landed on user ${user.id} with plan ${user.plan}; refund it manually`,
            );
          }
          current.status = 'paid';
          current.paidAt = now;
        } else if (status.status === 'PAID') {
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
            gateway: 'tripay',
          });
          const sub = await subscriptions.save(subscription);
          await manager.update(
            'users',
            { id: user.id },
            {
              plan: tier,
              planExpiresAt: end,
              // Energy refills with the period it belongs to: renewing early
              // does not hand out a second allowance before the first ends.
              energyAnchorAt: start,
              // Paying for a plan again takes a cancellation back.
              planCanceledAt: null,
              storagePurgeAt: null,
              storagePurgeWarnedAt: null,
              storagePurgeFinalWarningAt: null,
            },
          );
          await this.energy.startCycle(manager, user, start);
          // Buying a plan during onboarding is choosing one. Done here rather
          // than by the checkout page, so closing the tab before it redirects
          // does not leave someone who paid on the plan picker.
          await manager
            .createQueryBuilder()
            .update('users')
            .set({ onboardingStep: 'plan' })
            .where('id = :id', { id: user.id })
            .andWhere('onboarded_at IS NULL')
            .andWhere("onboarding_step = 'survey'")
            .execute();
          current.subscriptionId = sub.id;
          current.status = 'paid';
          current.paidAt = now;
          receipt = { user, activeUntil: end };
        } else if (status.status === 'EXPIRED') current.status = 'expired';
        else if (status.status === 'REFUND') current.status = 'refunded';
        else if (status.status === 'FAILED') current.status = 'failed';
        return repo.save(current);
      },
    );
    if (receipt) await this.sendReceipt(saved, receipt);
    return saved;
  }

  /** A written record of the date and the missing refund, with the way back. */
  private async sendCancellation(
    { user, endsAt }: { user: User; endsAt: Date },
    canceledAt: string,
  ): Promise<void> {
    const tier = planTier(user, new Date());
    if (tier === 'free') return;
    const email = planCanceledEmail({
      name: user.displayName?.trim() || 'kamu',
      timeZone: user.timezone,
      tier,
      endsAt,
      resumeUrl: new URL('/langganan', this.webAppUrl).toString(),
    });
    await this.queueQuietly(
      () =>
        this.mail.enqueueOnce(
          mailMessage(user.email, email, 'plan-canceled'),
          `plan-canceled:${user.id}:${canceledAt}`,
        ),
      `Cancellation email for user ${user.id}`,
    );
  }

  /**
   * Once per payment, and only while it can still be paid. Tripay is not
   * relied on for this: whether it mails `customer_email` is a merchant
   * setting, and the dashboard link is ours either way.
   */
  private async sendPending(user: User, payment: Payment): Promise<void> {
    if (payment.status !== 'pending' || !payment.payCode) return;
    if (payment.expiresAt <= new Date()) return;
    const email = paymentPendingEmail({
      name: user.displayName?.trim() || 'kamu',
      timeZone: user.timezone,
      tier: tierOfBillingPlan(payment.plan),
      period: payment.plan.endsWith('_yearly') ? 'yearly' : 'monthly',
      upgrade: payment.kind === 'upgrade',
      amountIdr: payment.amountIdr,
      method: payment.paymentName ?? payment.method.toUpperCase(),
      payCode: payment.payCode,
      expiresAt: payment.expiresAt,
      checkoutUrl: new URL(
        `/checkout/${payment.id}`,
        this.webAppUrl,
      ).toString(),
    });
    await this.queueQuietly(
      () =>
        this.mail.enqueueOnce(
          mailMessage(user.email, email, 'payment-pending'),
          `payment-pending:${payment.id}`,
        ),
      `Pending-payment email for payment ${payment.id}`,
    );
  }

  /** The action already happened; an email that failed to queue is not worth a 500. */
  private async queueQuietly(
    enqueue: () => Promise<unknown>,
    what: string,
  ): Promise<void> {
    try {
      await enqueue();
    } catch (error) {
      this.logger.error(
        `${what} was not queued`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  /** After commit: a receipt must never describe a payment that rolled back. */
  private async sendReceipt(
    payment: Payment,
    { user, activeUntil }: { user: User; activeUntil: Date },
  ): Promise<void> {
    const email = paymentReceivedEmail({
      name: user.displayName?.trim() || 'kamu',
      timeZone: user.timezone,
      tier: tierOfBillingPlan(payment.plan),
      period: payment.plan.endsWith('_yearly') ? 'yearly' : 'monthly',
      amountIdr: payment.amountIdr,
      method: payment.paymentName ?? payment.method.toUpperCase(),
      reference: payment.gatewayReference ?? payment.gatewayOrderId,
      paidAt: payment.paidAt ?? new Date(),
      activeUntil,
      billingUrl: new URL('/langganan', this.webAppUrl).toString(),
    });
    try {
      await this.mail.enqueue(
        {
          to: user.email,
          subject: email.subject,
          html: email.html,
          text: email.text,
          tags: [{ name: 'kind', value: 'payment-received' }],
        },
        `payment-paid:${payment.id}`,
      );
    } catch (error) {
      // The plan is already active; a missing receipt is not worth a 500.
      this.logger.error(
        `Receipt for payment ${payment.id} was not queued`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }
}
