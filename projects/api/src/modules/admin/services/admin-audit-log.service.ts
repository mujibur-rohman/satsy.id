import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AuditLog } from '../../../database/entities/index.js';
import type { AuditFilterDto } from '../dto/admin-query.dto.js';

@Injectable()
export class AdminAuditLogService {
  constructor(private readonly source: DataSource) {}

  /** §4.14. The log read back, with the filters an incident actually needs. */
  async list(filter: AuditFilterDto) {
    const query = this.source.createQueryBuilder(AuditLog, 'a');

    if (filter.actor) {
      // Prefix match so `admin` finds every `admin:<kid>` without the operator
      // having to know which key was in use that week.
      query.andWhere('a.actor LIKE :actor', { actor: `${filter.actor}%` });
    }
    if (filter.action)
      query.andWhere('a.action = :action', { action: filter.action });
    if (filter.userId)
      query.andWhere('a.user_id = :userId', { userId: filter.userId });
    if (filter.from) {
      query.andWhere('a.created_at >= :from', { from: new Date(filter.from) });
    }
    if (filter.to) {
      query.andWhere('a.created_at <= :to', { to: new Date(filter.to) });
    }

    const [rows, total] = await query
      .orderBy('a.created_at', 'DESC')
      .skip(filter.offset)
      .take(filter.limit)
      .getManyAndCount();

    return {
      total,
      page: filter.page,
      limit: filter.limit,
      rows: rows.map((row) => ({ ...row, id: String(row.id) })),
    };
  }

  /** §4.14. Weekly counts of the actions a regulator would ask about. */
  async summary() {
    return this.source.query<
      { week: string; action: string; count: string }[]
    >(`
      SELECT date_trunc('week', created_at)::date::text AS week,
             action, count(*)::text AS count
        FROM audit_log
       WHERE created_at > now() - interval '90 days'
       GROUP BY 1, 2 ORDER BY 1 DESC, 3 DESC
    `);
  }
}
