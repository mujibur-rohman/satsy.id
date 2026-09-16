import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

@Injectable()
export class AdminCalendarService {
  constructor(private readonly source: DataSource) {}

  /**
   * §4.7. A watch channel that lapses does not error — synchronisation just
   * stops, quietly, until someone notices events are missing. That is why the
   * expiring list is here and not only in the alert.
   */
  async summary() {
    const [byStatus, expiringWatches, errors, lag] = await Promise.all([
      this.source.query<{ status: string; count: string }[]>(`
        SELECT status, count(*)::text AS count
          FROM calendar_connections GROUP BY 1
      `),
      this.source.query<
        { id: string; userId: string; watchExpiresAt: string }[]
      >(`
        SELECT id, user_id AS "userId", watch_expires_at AS "watchExpiresAt"
          FROM calendar_connections
         WHERE status = 'active' AND watch_expires_at IS NOT NULL
           AND watch_expires_at < now() + interval '24 hours'
         ORDER BY watch_expires_at ASC
         LIMIT 100
      `),
      this.source.query<{ code: string; count: string }[]>(`
        SELECT last_error_code AS code, count(*)::text AS count
          FROM calendar_connections
         WHERE last_error_code IS NOT NULL
         GROUP BY 1 ORDER BY 2 DESC
      `),
      this.source.query<{ p50: number | null; p95: number | null }[]>(`
        SELECT percentile_cont(0.5) WITHIN GROUP (
                 ORDER BY EXTRACT(EPOCH FROM (now() - last_synced_at))
               ) AS p50,
               percentile_cont(0.95) WITHIN GROUP (
                 ORDER BY EXTRACT(EPOCH FROM (now() - last_synced_at))
               ) AS p95
          FROM calendar_connections
         WHERE status = 'active' AND last_synced_at IS NOT NULL
      `),
    ]);

    return {
      byStatus,
      expiringWatches,
      errors,
      syncLagSeconds: lag[0] ?? { p50: null, p95: null },
    };
  }
}
