import { createHash } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { REDIS_CLIENT } from '../../../services/redis/redis.module.js';

const PREFIX = 'satsy:admin:cache:';

/**
 * Admin app §6.2.
 *
 * The summary screens poll every 15 seconds, and their queries scan the same
 * tables the agent writes to. Thirty to sixty seconds of staleness is
 * invisible on a dashboard and is the difference between one query a minute
 * and one every time a tab is open.
 *
 * A Redis failure returns the freshly computed value rather than an error:
 * the cache exists to protect Postgres, not to be a dependency of its own.
 */
@Injectable()
export class AdminCacheService {
  private readonly logger = new Logger(AdminCacheService.name);

  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  async wrap<T>(
    key: string,
    ttlSeconds: number,
    compute: () => Promise<T>,
    query?: unknown,
  ): Promise<T> {
    const full = query
      ? `${PREFIX}${key}:${createHash('sha256').update(JSON.stringify(query)).digest('hex').slice(0, 16)}`
      : `${PREFIX}${key}`;

    try {
      const hit = await this.redis.get(full);
      if (hit) return JSON.parse(hit) as T;
    } catch (error) {
      this.logger.warn(`Cache read failed: ${(error as Error).message}`);
    }

    const value = await compute();

    try {
      await this.redis.set(full, JSON.stringify(value), 'EX', ttlSeconds);
    } catch (error) {
      this.logger.warn(`Cache write failed: ${(error as Error).message}`);
    }

    return value;
  }
}
