import {
  Global,
  Inject,
  Module,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';
import type { QueueConfig } from '../../config/configuration.js';

export const REDIS_CLIENT = Symbol('REDIS_CLIENT');

/**
 * A plain Redis connection, separate from the one BullMQ owns.
 *
 * BullMQ's connection runs blocking commands; borrowing it for a `SCAN` or an
 * `INFO` means those wait behind a five-second blocking pop. One extra
 * connection is cheaper than that coupling.
 */
@Global()
@Module({
  providers: [
    {
      provide: REDIS_CLIENT,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        new Redis(config.getOrThrow<QueueConfig>('queue').redisUrl, {
          maxRetriesPerRequest: 2,
        }),
    },
  ],
  exports: [REDIS_CLIENT],
})
export class RedisModule implements OnApplicationShutdown {
  constructor(@Inject(REDIS_CLIENT) private readonly client: Redis) {}

  async onApplicationShutdown(): Promise<void> {
    await this.client.quit();
  }
}
