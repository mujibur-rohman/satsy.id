import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Payment } from '../../../database/entities/index.js';
import { BillingService } from '../../billing/billing.service.js';
import type { PaymentFilterDto } from '../dto/admin-query.dto.js';
import { AdminAuditService } from './admin-audit.service.js';

@Injectable()
export class AdminBillingService {
  constructor(
    private readonly source: DataSource,
    private readonly billing: BillingService,
    private readonly audit: AdminAuditService,
  ) {}

  /**
   * §4.10. MRR, revenue and conversion.
   *
   * Yearly plans are divided by twelve rather than counted whole: a month in
   * which two annual subscriptions landed would otherwise read as a tenfold
   * jump that unwinds by itself the following month.
   */
  async summary() {
    const [mrr, revenue, byMethod, funnel, expiring, canceled, conversion] =
      await Promise.all([
        this.source.query<
          { plan: string; subscribers: string; mrrIdr: string }[]
        >(`
          SELECT plan, count(*)::text AS subscribers,
                 sum(CASE WHEN plan LIKE '%_yearly'
                          THEN price_idr / 12.0 ELSE price_idr END)::bigint::text AS "mrrIdr"
            FROM subscriptions
           WHERE status = 'active' AND current_period_end > now()
           GROUP BY 1
        `),
        this.source.query<{ day: string; amountIdr: string; count: string }[]>(`
          SELECT date_trunc('day', paid_at) AS day,
                 sum(amount_idr)::text AS "amountIdr",
                 count(*)::text AS count
            FROM payments
           WHERE status = 'paid' AND paid_at > now() - interval '30 days'
           GROUP BY 1 ORDER BY 1
        `),
        this.source.query<
          { method: string; amountIdr: string; count: string }[]
        >(`
          SELECT method, sum(amount_idr)::text AS "amountIdr",
                 count(*)::text AS count
            FROM payments
           WHERE status = 'paid' AND paid_at > now() - interval '30 days'
           GROUP BY 1 ORDER BY 2 DESC
        `),
        // Expiry is read from the clock, not from `status`: a code nobody
        // touched again still says `pending` long after it ran out.
        this.source.query<
          { method: string; created: string; paid: string; expired: string }[]
        >(`
          SELECT method,
                 count(*)::text AS created,
                 count(*) FILTER (WHERE status = 'paid')::text AS paid,
                 count(*) FILTER (
                   WHERE status <> 'paid' AND expires_at < now()
                 )::text AS expired
            FROM payments
           WHERE created_at > now() - interval '30 days'
           GROUP BY 1 ORDER BY 2 DESC
        `),
        this.source.query<
          { userId: string; plan: string; currentPeriodEnd: string }[]
        >(`
          SELECT user_id AS "userId", plan,
                 current_period_end AS "currentPeriodEnd"
            FROM subscriptions
           WHERE status = 'active'
             AND current_period_end BETWEEN now() AND now() + interval '7 days'
           ORDER BY current_period_end ASC
        `),
        this.source.query<{ count: string }[]>(`
          SELECT count(*)::text AS count FROM users
           WHERE plan_canceled_at > date_trunc('month', now())
             AND account_kind = 'personal'
        `),
        this.source.query<{ signups: string; converted: string }[]>(`
          SELECT count(*)::text AS signups,
                 count(*) FILTER (
                   WHERE EXISTS (
                     SELECT 1 FROM payments p
                      WHERE p.user_id = u.id AND p.status = 'paid'
                   )
                 )::text AS converted
            FROM users u
           WHERE u.deleted_at IS NULL
             AND u.account_kind = 'personal'
             AND u.created_at > now() - interval '90 days'
        `),
      ]);

    return {
      mrr,
      mrrTotalIdr: mrr.reduce((total, row) => total + Number(row.mrrIdr), 0),
      revenue,
      byMethod,
      funnel,
      expiringIn7Days: expiring,
      canceledThisMonth: Number(canceled[0]?.count ?? 0),
      conversion: conversion[0],
    };
  }

  async payments(filter: PaymentFilterDto) {
    const query = this.source
      .createQueryBuilder(Payment, 'p')
      .leftJoin('users', 'u', 'u.id = p.user_id')
      .select([
        'p.id AS id',
        'p.user_id AS "userId"',
        'u.email AS email',
        'p.plan AS plan',
        'p.kind AS kind',
        'p.status AS status',
        'p.amount_idr AS "amountIdr"',
        'p.method AS method',
        'p.gateway_order_id AS "gatewayOrderId"',
        'p.gateway_reference AS "gatewayReference"',
        'p.expires_at AS "expiresAt"',
        'p.paid_at AS "paidAt"',
        'p.created_at AS "createdAt"',
      ]);

    if (filter.status)
      query.andWhere('p.status = :status', { status: filter.status });
    if (filter.method)
      query.andWhere('p.method = :method', { method: filter.method });
    if (filter.from) {
      query.andWhere('p.created_at >= :from', { from: new Date(filter.from) });
    }
    if (filter.to) {
      query.andWhere('p.created_at <= :to', { to: new Date(filter.to) });
    }

    const total = await query.getCount();
    const rows = await query
      .orderBy('p.created_at', 'DESC')
      .offset(filter.offset)
      .limit(filter.limit)
      .getRawMany();

    return { total, page: filter.page, limit: filter.limit, rows };
  }

  /**
   * §4.10. Both of these mean the Tripay callback did not arrive.
   *
   * A payment that was taken but changed nothing is the worst failure this
   * system has: the money left the user's account and the product did not
   * change. It is listed first for that reason.
   */
  async anomalies() {
    const [paidWithoutPlan, pendingPastExpiry] = await Promise.all([
      this.source.query(`
        SELECT p.id, p.user_id AS "userId", u.email, p.plan, p.amount_idr AS "amountIdr",
               p.paid_at AS "paidAt", u.plan AS "userPlan",
               u.plan_expires_at AS "planExpiresAt"
          FROM payments p
          JOIN users u ON u.id = p.user_id
         WHERE p.status = 'paid'
           AND p.kind = 'purchase'
           AND (u.plan = 'free' OR u.plan_expires_at IS NULL OR u.plan_expires_at < p.paid_at)
         ORDER BY p.paid_at DESC
         LIMIT 100
      `),
      this.source.query(`
        SELECT p.id, p.user_id AS "userId", u.email, p.method,
               p.amount_idr AS "amountIdr", p.expires_at AS "expiresAt",
               p.created_at AS "createdAt"
          FROM payments p
          JOIN users u ON u.id = p.user_id
         WHERE p.status = 'pending'
           AND p.expires_at < now() - interval '1 hour'
         ORDER BY p.expires_at DESC
         LIMIT 100
      `),
    ]);

    return { paidWithoutPlan, pendingPastExpiry };
  }

  /** §4.10. Asks the gateway again, through the same code the user's own retry uses. */
  async recheck(paymentId: string, reason: string, actor: string, ip?: string) {
    const payment = await this.source
      .getRepository(Payment)
      .findOneBy({ id: paymentId });

    if (!payment) {
      throw new NotFoundException(`Pembayaran ${paymentId} tidak ditemukan`);
    }

    await this.audit.record({
      actor,
      action: 'admin_action',
      userId: payment.userId,
      target: `payment:${paymentId}`,
      metadata: {
        op: 'recheck_payment',
        reason,
        before: { status: payment.status },
      },
      ipAddress: ip,
    });

    return this.billing.refresh(payment.userId, paymentId);
  }
}
