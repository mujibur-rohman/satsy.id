import { createHmac } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import type { VisitsConfig } from '../../config/configuration.js';

export const VISIT_PERIODS = {
  day: { interval: '1 day', buckets: 30 },
  week: { interval: '1 week', buckets: 12 },
  month: { interval: '1 month', buckets: 12 },
} as const;
export type VisitPeriod = keyof typeof VISIT_PERIODS;

type VisitRow = {
  periodStart: string;
  visits: string;
  uniqueVisitors: string;
};

@Injectable()
export class VisitsService {
  private readonly key?: string;

  constructor(
    private readonly source: DataSource,
    config: ConfigService,
  ) {
    this.key = config.getOrThrow<VisitsConfig>('visits').ingestKey;
  }

  async record(visitorId: string): Promise<void> {
    if (!this.key) throw new Error('Visit ingestion is not configured');
    const visitorHash = createHmac('sha256', this.key)
      .update(visitorId)
      .digest('hex');
    await this.source.query(
      'INSERT INTO landing_visits (visitor_hash) VALUES ($1)',
      [visitorHash],
    );
  }

  async report(period: VisitPeriod) {
    const { interval, buckets } = VISIT_PERIODS[period];
    const rows = await this.source.query<VisitRow[]>(
      `WITH periods AS (
         SELECT generate_series(
           date_trunc($1, now() AT TIME ZONE 'Asia/Jakarta') - ($2::int - 1) * $3::interval,
           date_trunc($1, now() AT TIME ZONE 'Asia/Jakarta'),
           $3::interval
         ) AS bucket
       )
       SELECT p.bucket::date::text AS "periodStart",
              count(v.id)::text AS visits,
              count(DISTINCT v.visitor_hash)::text AS "uniqueVisitors"
         FROM periods p
         LEFT JOIN landing_visits v
           ON v.visited_at >= (p.bucket AT TIME ZONE 'Asia/Jakarta')
          AND v.visited_at < ((p.bucket + $3::interval) AT TIME ZONE 'Asia/Jakarta')
        GROUP BY p.bucket ORDER BY p.bucket`,
      [period, buckets, interval],
    );

    const [overall] = await this.source.query<{ uniqueVisitors: string }[]>(
      `SELECT count(DISTINCT visitor_hash)::text AS "uniqueVisitors"
         FROM landing_visits
        WHERE visited_at >= ($1::date AT TIME ZONE 'Asia/Jakarta')
          AND visited_at < (($2::date + $3::interval) AT TIME ZONE 'Asia/Jakarta')`,
      [rows[0].periodStart, rows.at(-1)!.periodStart, interval],
    );

    const totalVisits = rows.reduce((sum, row) => sum + Number(row.visits), 0);
    const uniqueVisitors = Number(overall.uniqueVisitors);
    return {
      period,
      timezone: 'Asia/Jakarta',
      rows: rows.map((row) => ({
        periodStart: row.periodStart,
        visits: Number(row.visits),
        uniqueVisitors: Number(row.uniqueVisitors),
        repeatVisits: Number(row.visits) - Number(row.uniqueVisitors),
      })),
      totals: {
        visits: totalVisits,
        uniqueVisitors,
        repeatVisits: totalVisits - uniqueVisitors,
      },
    };
  }
}
