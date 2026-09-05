import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditLog, type AuditAction } from '../../database/entities/index.js';

export interface AuditEntry {
  userId: string | null;
  actor: string;
  action: AuditAction;
  target?: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
}

/**
 * 06-privasi-keamanan-pdp.md makes this log mandatory, so it is written on the
 * request path — an entry that only lands if a background job survives is not
 * an audit trail.
 *
 * A failed write is logged and swallowed. Refusing the consent the user just
 * gave because the audit insert failed would punish them for our problem, and
 * the loud log is what brings the gap to attention.
 */
@Injectable()
export class AuditLogService {
  private readonly logger = new Logger(AuditLogService.name);

  constructor(
    @InjectRepository(AuditLog)
    private readonly repository: Repository<AuditLog>,
  ) {}

  async record(entry: AuditEntry): Promise<void> {
    try {
      await this.repository.save(
        this.repository.create({
          userId: entry.userId,
          actor: entry.actor,
          action: entry.action,
          target: entry.target ?? null,
          metadata: entry.metadata ?? null,
          ipAddress: entry.ipAddress ?? null,
        }),
      );
    } catch (error) {
      this.logger.error(
        `Failed to record ${entry.action} for user ${entry.userId ?? 'unknown'}`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }
}
