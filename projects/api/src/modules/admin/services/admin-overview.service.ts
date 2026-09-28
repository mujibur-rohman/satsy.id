import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import type { AdminConfig } from '../../../config/configuration.js';
import { AdminQueuesService } from './admin-queues.service.js';
import { AdminSystemService } from './admin-system.service.js';

/** Everything on this screen is a number from today, in the operator's day. */
const TZ = 'Asia/Jakarta';

@Injectable()
export class AdminOverviewService {
  private readonly admin: AdminConfig;

  constructor(
    private readonly source: DataSource,
    private readonly system: AdminSystemService,
    private readonly queues: AdminQueuesService,
    config: ConfigService,
  ) {
    this.admin = config.getOrThrow<AdminConfig>('admin');
  }

  /**
   * §4.1. One screen, five questions.
   *
   * Every count is compared against yesterday and against a week ago, because
   * a number on its own cannot be read: 42 signups is excellent or alarming
   * depending only on what the last two days were.
   */
  async build() {
    const [processes, queues, today, trend, attention] = await Promise.all([
      this.system.processes(),
      this.queues.counts(),
      this.today(),
      this.trend(),
      this.attention(),
    ]);

    return {
      generatedAt: new Date().toISOString(),
      timezone: TZ,
      processes,
      queues,
      today,
      trend,
      attention,
      budget: { aiDailyUsd: this.admin.aiDailyBudgetUsd },
    };
  }

  /**
   * Three days in one pass: today, yesterday, and the same weekday last week.
   * Three separate round trips would produce three slightly different "now".
   */
  private async today() {
    const [row] = await this.source.query<Record<string, string>[]>(`
      WITH days AS (
        SELECT (now() AT TIME ZONE '${TZ}')::date AS today,
               (now() AT TIME ZONE '${TZ}')::date - 1 AS yesterday,
               (now() AT TIME ZONE '${TZ}')::date - 7 AS last_week
      )
      SELECT
        (SELECT count(*) FROM users, days
          WHERE deleted_at IS NULL AND account_kind = 'personal'
            AND (created_at AT TIME ZONE '${TZ}')::date = days.today)::text AS "signupsToday",
        (SELECT count(*) FROM users, days
          WHERE deleted_at IS NULL AND account_kind = 'personal'
            AND (created_at AT TIME ZONE '${TZ}')::date = days.yesterday)::text AS "signupsYesterday",
        (SELECT count(*) FROM users, days
          WHERE deleted_at IS NULL AND account_kind = 'personal'
            AND (created_at AT TIME ZONE '${TZ}')::date = days.last_week)::text AS "signupsLastWeek",
        (SELECT count(DISTINCT COALESCE(g.owner_user_id, m.user_id))
           FROM messages m LEFT JOIN groups g ON g.workspace_user_id = m.user_id, days
          WHERE m.direction = 'inbound'
            AND (m.created_at AT TIME ZONE '${TZ}')::date = days.today)::text AS "dauToday",
        (SELECT count(DISTINCT COALESCE(g.owner_user_id, m.user_id))
           FROM messages m LEFT JOIN groups g ON g.workspace_user_id = m.user_id, days
          WHERE m.direction = 'inbound'
            AND (m.created_at AT TIME ZONE '${TZ}')::date = days.yesterday)::text AS "dauYesterday",
        (SELECT count(*) FROM messages, days
          WHERE direction = 'inbound'
            AND (created_at AT TIME ZONE '${TZ}')::date = days.today)::text AS "inboundToday",
        (SELECT count(*) FROM agent_turns, days
          WHERE (created_at AT TIME ZONE '${TZ}')::date = days.today)::text AS "turnsToday",
        (SELECT count(*) FROM payments, days
          WHERE status = 'paid'
            AND (paid_at AT TIME ZONE '${TZ}')::date = days.today)::text AS "paymentsToday",
        (SELECT COALESCE(sum(amount_idr), 0) FROM payments, days
          WHERE status = 'paid'
            AND (paid_at AT TIME ZONE '${TZ}')::date = days.today)::text AS "revenueTodayIdr",
        (SELECT COALESCE(sum(cost_micro_usd), 0) FROM messages, days
          WHERE (created_at AT TIME ZONE '${TZ}')::date = days.today)::text AS "aiCostTodayMicroUsd",
        (SELECT count(*) FROM items, days
          WHERE kind = 'reminder' AND notified_at IS NOT NULL
            AND (notified_at AT TIME ZONE '${TZ}')::date = days.today)::text AS "remindersSentToday",
        (SELECT count(*) FROM items, days
          WHERE kind = 'reminder' AND notified_at IS NOT NULL AND due_at IS NOT NULL
            AND (notified_at AT TIME ZONE '${TZ}')::date = days.today
            AND notified_at <= due_at - COALESCE(lead_minutes, 0) * interval '1 minute' + interval '60 seconds')::text AS "remindersOnTimeToday",
        (SELECT count(*) FROM users WHERE plan <> 'free' AND deleted_at IS NULL
          AND account_kind = 'personal')::text AS "payingUsers",
        (SELECT COALESCE(sum(CASE WHEN plan LIKE '%_yearly' THEN price_idr / 12.0 ELSE price_idr END), 0)::bigint
           FROM subscriptions WHERE status = 'active' AND current_period_end > now())::text AS "mrrIdr"
      FROM days
    `);

    return {
      ...row,
      aiCostTodayIdr: Math.round(
        (Number(row.aiCostTodayMicroUsd) / 1_000_000) * this.admin.usdIdrRate,
      ),
    };
  }

  /** §4.1. Thirty days of the three lines worth watching daily. */
  private async trend() {
    return this.source.query<
      { day: string; dau: string; signups: string; revenueIdr: string }[]
    >(`
      WITH days AS (
        SELECT generate_series(
          (now() AT TIME ZONE '${TZ}')::date - 29,
          (now() AT TIME ZONE '${TZ}')::date,
          interval '1 day'
        )::date AS day
      )
      SELECT d.day::text AS day,
             (SELECT count(DISTINCT COALESCE(g.owner_user_id, m.user_id))
                FROM messages m LEFT JOIN groups g ON g.workspace_user_id = m.user_id
               WHERE m.direction = 'inbound'
                 AND (m.created_at AT TIME ZONE '${TZ}')::date = d.day)::text AS dau,
             (SELECT count(*) FROM users u
               WHERE u.deleted_at IS NULL AND u.account_kind = 'personal'
                 AND (u.created_at AT TIME ZONE '${TZ}')::date = d.day)::text AS signups,
             (SELECT COALESCE(sum(amount_idr), 0) FROM payments p
               WHERE p.status = 'paid'
                 AND (p.paid_at AT TIME ZONE '${TZ}')::date = d.day)::text AS "revenueIdr"
        FROM days d ORDER BY d.day
    `);
  }

  /** §4.1. The only list on the screen that should ever be empty. */
  private async attention() {
    const [row] = await this.source.query<Record<string, string>[]>(`
      SELECT
        (SELECT count(*) FROM items
          WHERE kind = 'reminder' AND status = 'active' AND deleted_at IS NULL
            AND notified_at IS NULL AND due_at < now() - interval '5 minutes')::text AS "missedReminders",
        (SELECT count(*) FROM payments
          WHERE status = 'pending' AND expires_at < now() - interval '1 hour')::text AS "stalePayments",
        (SELECT count(*) FROM calendar_connections
          WHERE status = 'needs_reauth')::text AS "calendarNeedsReauth",
        (SELECT count(*) FROM agent_turns
          WHERE completed_at IS NULL AND created_at < now() - interval '2 minutes')::text AS "stuckTurns",
        (SELECT count(*) FROM attachments
          WHERE extraction_status = 'pending' AND deleted_at IS NULL
            AND created_at < now() - interval '10 minutes')::text AS "stuckAttachments",
        (SELECT count(*) FROM audit_log
          WHERE action = 'admin_login_failed'
            AND created_at > now() - interval '15 minutes')::text AS "failedAdminLogins"
    `);

    return row;
  }
}
