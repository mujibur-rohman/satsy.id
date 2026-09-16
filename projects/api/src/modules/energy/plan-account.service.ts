import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { User } from '../../database/entities/index.js';
import {
  inTransaction,
  transactionManager,
} from '../../database/transaction-context.js';
import { freePlanPurgeDate } from '../storage-retention/storage-usage.js';
import { planTier } from '../users/plan.js';

/**
 * The account row, locked, with its plan already brought up to date.
 *
 * Everything that reads a plan to decide something — spending energy, paying,
 * cancelling — goes through here, so two of those can never interleave and a
 * plan that lapsed an hour ago is never treated as live because the hourly
 * sweep has not reached it yet.
 */
@Injectable()
export class PlanAccountService {
  constructor(private readonly source: DataSource) {}

  async withUser<T>(
    id: string,
    work: (user: User, manager: EntityManager) => Promise<T>,
  ): Promise<T> {
    const run = async (manager: EntityManager) => {
      const user = await manager
        .getRepository(User)
        .findOneOrFail({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (user.plan !== 'free' && planTier(user) === 'free') {
        const purgeAt = await freePlanPurgeDate(manager, user.id);
        const lapsed = {
          plan: 'free' as const,
          planExpiresAt: null,
          planCanceledAt: null,
          storagePurgeAt: purgeAt,
          storagePurgeWarnedAt: null,
          storagePurgeFinalWarningAt: null,
        };
        await manager.getRepository(User).update(user.id, lapsed);
        Object.assign(user, lapsed);
      }
      return work(user, manager);
    };
    const manager = transactionManager();
    return manager ? run(manager) : inTransaction(this.source, run);
  }
}
