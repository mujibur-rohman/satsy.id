import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  AuditLog,
  type AuditAction,
} from '../../../database/entities/index.js';

export interface AdminAuditEntry {
  actor: string;
  action: AuditAction;
  userId?: string | null;
  target?: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
}

/**
 * Admin app §6.2.
 *
 * Deliberately not `AuditLogService`. That one swallows a failed write so a
 * user's own consent is never refused because of our storage problem. The
 * trade-off inverts here: an admin action that touched someone's account and
 * left no trace is worse than an admin action that did not happen, so a
 * failed audit write aborts the operation.
 *
 * Write the audit *before* the effect for the same reason.
 */
@Injectable()
export class AdminAuditService {
  constructor(
    @InjectRepository(AuditLog)
    private readonly repository: Repository<AuditLog>,
  ) {}

  async record(entry: AdminAuditEntry): Promise<void> {
    try {
      await this.repository.save(
        this.repository.create({
          userId: entry.userId ?? null,
          actor: entry.actor,
          action: entry.action,
          target: entry.target ?? null,
          metadata: entry.metadata ?? null,
          ipAddress: entry.ipAddress ?? null,
        }),
      );
    } catch (error) {
      throw new ServiceUnavailableException(
        `Aksi dibatalkan: audit log tidak bisa ditulis (${(error as Error).message})`,
      );
    }
  }
}
