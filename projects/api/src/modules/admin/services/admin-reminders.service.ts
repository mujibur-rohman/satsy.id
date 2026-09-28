import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Item } from '../../../database/entities/index.js';
import { ReminderSchedulerService } from '../../reminders/reminder-scheduler.service.js';

/** §4.5. Later than this and the reminder counts as missed, not merely late. */
const MISSED_AFTER_MINUTES = 5;

@Injectable()
export class AdminRemindersService {
  constructor(
    private readonly source: DataSource,
    private readonly scheduler: ReminderSchedulerService,
  ) {}

  /**
   * §4.5. Punctuality, not volume.
   *
   * "How many reminders went out" says nothing a user would recognise. The
   * number they feel is the gap between when a reminder was due and when it
   * arrived, so that is what the percentiles measure.
   */
  async summary() {
    const [dueSoon, punctuality, paused, recurring] = await Promise.all([
      this.source.query<{ bucket: string; count: string }[]>(`
        SELECT to_char(date_trunc('hour', due_at)
                 + floor(extract(minute FROM due_at) / 5) * interval '5 minutes',
               'YYYY-MM-DD"T"HH24:MI:SSOF') AS bucket,
               count(*)::text AS count
          FROM items
         WHERE kind = 'reminder' AND status = 'active' AND deleted_at IS NULL
           AND notified_at IS NULL
           AND due_at BETWEEN now() AND now() + interval '1 hour'
         GROUP BY 1 ORDER BY 1
      `),
      this.punctuality(),
      this.source.query<{ count: string }[]>(
        `SELECT count(*)::text AS count FROM users
          WHERE reminders_paused_at IS NOT NULL AND deleted_at IS NULL
            AND account_kind = 'personal'`,
      ),
      this.source.query<{ count: string }[]>(
        `SELECT count(*)::text AS count FROM items
          WHERE kind = 'reminder' AND status = 'active'
            AND deleted_at IS NULL AND recurrence IS NOT NULL`,
      ),
    ]);

    return {
      dueNextHour: dueSoon,
      punctuality,
      pausedUsers: Number(paused[0]?.count ?? 0),
      activeRecurring: Number(recurring[0]?.count ?? 0),
    };
  }

  /**
   * §4.5. Item id, user id, lateness and channel — never the title. What the
   * reminder says is the user's, and knowing that it is late does not need it.
   */
  async missed(limit: number) {
    return this.source.query<
      {
        id: string;
        userId: string;
        lateSeconds: number;
        dueAt: string;
        channel: string;
      }[]
    >(
      `SELECT i.id,
              i.user_id AS "userId",
              EXTRACT(EPOCH FROM (now() - (i.due_at - COALESCE(i.lead_minutes, 0) * interval '1 minute')))::int AS "lateSeconds",
              i.due_at AS "dueAt",
              u.primary_channel AS channel
         FROM items i
         JOIN users u ON u.id = i.user_id
        WHERE i.kind = 'reminder' AND i.status = 'active'
          AND i.deleted_at IS NULL AND i.notified_at IS NULL
          AND i.due_at < now() - interval '${MISSED_AFTER_MINUTES} minutes'
        ORDER BY i.due_at ASC
        LIMIT $1`,
      [limit],
    );
  }

  /** §4.5. Re-enqueues through the scheduler; no direct write to the queue. */
  async redeliver(itemId: string): Promise<void> {
    const item = await this.source
      .getRepository(Item)
      .findOne({ where: { id: itemId }, relations: { user: true } });

    if (!item || item.kind !== 'reminder') {
      throw new NotFoundException(`Pengingat ${itemId} tidak ditemukan`);
    }

    // `sync` re-reads the item's own schedule, so a reminder whose due date
    // moved since it was missed fires at the new time, not the old one.
    await this.scheduler.sync(item, item.user?.timezone ?? 'Asia/Jakarta');
  }

  private async punctuality() {
    // Both windows come from one scan, and `7d` includes the last 24 hours
    // rather than excluding it — "the week" that stops a day ago is a window
    // nobody asked for.
    return this.source.query<
      {
        window: string;
        p50: number | null;
        p95: number | null;
        p99: number | null;
        onTimeRatio: number | null;
        sent: string;
      }[]
    >(`
      WITH delays AS (
        SELECT notified_at,
               EXTRACT(EPOCH FROM (
                 notified_at - (due_at - COALESCE(lead_minutes, 0) * interval '1 minute')
               )) AS delay_seconds
          FROM items
         WHERE kind = 'reminder' AND notified_at IS NOT NULL
           AND due_at IS NOT NULL
           AND notified_at > now() - interval '7 days'
      ),
      windows AS (
        SELECT '24h' AS window, interval '24 hours' AS span
        UNION ALL SELECT '7d', interval '7 days'
      )
      SELECT w.window,
             percentile_cont(0.5) WITHIN GROUP (ORDER BY d.delay_seconds) AS p50,
             percentile_cont(0.95) WITHIN GROUP (ORDER BY d.delay_seconds) AS p95,
             percentile_cont(0.99) WITHIN GROUP (ORDER BY d.delay_seconds) AS p99,
             avg(CASE WHEN d.delay_seconds <= 60 THEN 1 ELSE 0 END) AS "onTimeRatio",
             count(d.*)::text AS sent
        FROM windows w
        LEFT JOIN delays d ON d.notified_at > now() - w.span
       GROUP BY w.window
    `);
  }
}
