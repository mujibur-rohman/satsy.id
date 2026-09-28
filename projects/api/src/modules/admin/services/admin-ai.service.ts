import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import type { AdminConfig } from '../../../config/configuration.js';
import type { DateRangeDto } from '../dto/admin-query.dto.js';

/** F11 §5 / 01 §10: the cost per paying user the product is priced around. */
const COST_TARGET_IDR_PER_USER = 12_000;

@Injectable()
export class AdminAiService {
  private readonly admin: AdminConfig;

  constructor(
    private readonly source: DataSource,
    config: ConfigService,
  ) {
    this.admin = config.getOrThrow<AdminConfig>('admin');
  }

  /**
   * §4.11. Tokens and cost, by day or by model.
   *
   * `cost_micro_usd` is the source, not a price applied at read time: what a
   * turn cost is a fact about the day it ran, and re-pricing history every
   * time `AI_PRICING` changes would quietly rewrite last month's numbers.
   */
  async cost(range: DateRangeDto, groupBy: 'day' | 'model') {
    const { from, to } = range.resolve();
    const dimension =
      groupBy === 'model'
        ? "COALESCE(model, 'unknown')"
        : "date_trunc('day', created_at)";

    const rows = await this.source.query<
      {
        key: string;
        tokensIn: string;
        tokensCached: string;
        tokensOut: string;
        costMicroUsd: string;
        turns: string;
      }[]
    >(
      `SELECT ${dimension}::text AS key,
              COALESCE(sum(tokens_in), 0)::text AS "tokensIn",
              COALESCE(sum(cache_read_tokens), 0)::text AS "tokensCached",
              COALESCE(sum(tokens_out), 0)::text AS "tokensOut",
              COALESCE(sum(cost_micro_usd), 0)::text AS "costMicroUsd",
              count(*)::text AS turns
         FROM messages
        WHERE created_at BETWEEN $1 AND $2
          AND (tokens_in IS NOT NULL OR tokens_out IS NOT NULL)
        GROUP BY 1 ORDER BY 1`,
      [from, to],
    );

    const totals = rows.reduce(
      (sum, row) => ({
        tokensIn: sum.tokensIn + Number(row.tokensIn),
        tokensCached: sum.tokensCached + Number(row.tokensCached),
        tokensOut: sum.tokensOut + Number(row.tokensOut),
        costMicroUsd: sum.costMicroUsd + Number(row.costMicroUsd),
      }),
      { tokensIn: 0, tokensCached: 0, tokensOut: 0, costMicroUsd: 0 },
    );

    return {
      from,
      to,
      groupBy,
      rows: rows.map((row) => ({
        ...row,
        // A ratio that drops on a repeated prompt is broken caching, and
        // nothing else reports it — the request still succeeds.
        cacheHitRatio:
          Number(row.tokensIn) > 0
            ? Number(row.tokensCached) / Number(row.tokensIn)
            : null,
        costIdr: this.toIdr(Number(row.costMicroUsd)),
      })),
      totals: {
        ...totals,
        costUsd: totals.costMicroUsd / 1_000_000,
        costIdr: this.toIdr(totals.costMicroUsd),
        cacheHitRatio:
          totals.tokensIn > 0 ? totals.tokensCached / totals.tokensIn : null,
      },
      usdIdrRate: this.admin.usdIdrRate,
      dailyBudgetUsd: this.admin.aiDailyBudgetUsd,
    };
  }

  /** §4.11. The twenty accounts the bill is actually made of, this month. */
  async topUsers(limit = 20) {
    const rows = await this.source.query<
      {
        userId: string;
        email: string;
        plan: string;
        turns: string;
        costMicroUsd: string;
      }[]
    >(
      `SELECT COALESCE(g.owner_user_id, m.user_id) AS "userId", u.email, u.plan,
              count(*)::text AS turns,
              COALESCE(sum(m.cost_micro_usd), 0)::text AS "costMicroUsd"
         FROM messages m
         LEFT JOIN groups g ON g.workspace_user_id = m.user_id
         JOIN users u ON u.id = COALESCE(g.owner_user_id, m.user_id)
        WHERE m.created_at >= date_trunc('month', now())
          AND m.cost_micro_usd IS NOT NULL
        GROUP BY 1, 2, 3
        ORDER BY sum(m.cost_micro_usd) DESC
        LIMIT $1`,
      [limit],
    );

    const [paid] = await this.source.query<{ count: string }[]>(`
      SELECT count(*)::text AS count FROM users
       WHERE plan <> 'free' AND deleted_at IS NULL AND account_kind = 'personal'
    `);

    const [monthCost] = await this.source.query<{ total: string }[]>(`
      SELECT COALESCE(sum(cost_micro_usd), 0)::text AS total FROM messages
       WHERE created_at >= date_trunc('month', now())
    `);

    const payingUsers = Number(paid?.count ?? 0);
    const totalIdr = this.toIdr(Number(monthCost?.total ?? 0));

    return {
      rows: rows.map((row) => ({
        ...row,
        costIdr: this.toIdr(Number(row.costMicroUsd)),
      })),
      payingUsers,
      costPerPayingUserIdr:
        payingUsers > 0 ? Math.round(totalIdr / payingUsers) : null,
      costTargetIdr: COST_TARGET_IDR_PER_USER,
      monthCostIdr: totalIdr,
    };
  }

  /**
   * §4.12. Volume, failures, and the turns nobody ever got an answer to.
   *
   * A turn still open after two minutes is a person staring at a chat that
   * never replied. That is the number on this screen that matters.
   */
  async agent(range: DateRangeDto) {
    const { from, to } = range.resolve();

    const [hourly, stuck, failureRate] = await Promise.all([
      this.source.query<{ hour: string; turns: string; failed: string }[]>(
        `SELECT date_trunc('hour', created_at) AS hour,
                count(*)::text AS turns,
                count(*) FILTER (WHERE failures > 0)::text AS failed
           FROM agent_turns
          WHERE created_at BETWEEN $1 AND $2
          GROUP BY 1 ORDER BY 1`,
        [from, to],
      ),
      this.source.query<
        { id: string; userId: string; ageSeconds: number; failures: number }[]
      >(`
        SELECT id, user_id AS "userId",
               EXTRACT(EPOCH FROM (now() - created_at))::int AS "ageSeconds",
               failures
          FROM agent_turns
         WHERE completed_at IS NULL
           AND created_at < now() - interval '2 minutes'
         ORDER BY created_at ASC LIMIT 100
      `),
      this.source.query<{ turns: string; failed: string }[]>(
        `SELECT count(*)::text AS turns,
                count(*) FILTER (WHERE failures > 0)::text AS failed
           FROM agent_turns WHERE created_at BETWEEN $1 AND $2`,
        [from, to],
      ),
    ]);

    return { from, to, hourly, stuck, totals: failureRate[0] };
  }

  private toIdr(microUsd: number): number {
    return Math.round((microUsd / 1_000_000) * this.admin.usdIdrRate);
  }
}
