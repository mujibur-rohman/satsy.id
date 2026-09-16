import { hostname } from 'node:os';
import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import type { Redis } from 'ioredis';
import { REDIS_CLIENT } from '../redis/redis.module.js';

/** The five processes of 02-arsitektur-teknis.md §6. */
export const PROCESS_NAMES = [
  'api',
  'gateway',
  'scheduler',
  'agent-worker',
  'ingest-worker',
] as const;
export type ProcessName = (typeof PROCESS_NAMES)[number];

export const HEARTBEAT_PREFIX = 'satsy:heartbeat:';

/** Injected per entrypoint so one service can name five processes. */
export const HEARTBEAT_PROCESS = Symbol('HEARTBEAT_PROCESS');

const INTERVAL_MS = 15_000;

/**
 * The key outlives three beats. One missed write is a busy event loop; three
 * in a row is a process that stopped.
 */
const TTL_SECONDS = 45;

export interface Heartbeat {
  process: ProcessName;
  host: string;
  pid: number;
  /** When this beat was written. What "how long ago" is measured from. */
  at: string;
  startedAt: string;
  uptimeSeconds: number;
  rssBytes: number;
  heapUsedBytes: number;
  version: string;
}

/**
 * Admin app §5.1.
 *
 * Workers have no HTTP port, so nothing outside them can ask whether they are
 * alive. They answer by writing to Redis on a timer instead: a key that
 * expired is a process that stopped writing, which is the same thing a failed
 * health probe would have told us.
 */
@Injectable()
export class HeartbeatService
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(HeartbeatService.name);
  private readonly key: string;
  private readonly startedAt = new Date();
  private timer: NodeJS.Timeout | null = null;

  constructor(
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    @Inject(HEARTBEAT_PROCESS) private readonly process: ProcessName,
  ) {
    this.key = `${HEARTBEAT_PREFIX}${this.process}:${hostname()}`;
  }

  onApplicationBootstrap(): void {
    void this.beat();
    this.timer = setInterval(() => void this.beat(), INTERVAL_MS);
    // Node must be allowed to exit on its own; a heartbeat is not a reason to
    // keep a process that has finished alive.
    this.timer.unref();
  }

  async onApplicationShutdown(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    // A clean stop removes its own key, so a planned restart does not look
    // like a crash for the next 45 seconds.
    await this.redis.del(this.key).catch(() => undefined);
  }

  private async beat(): Promise<void> {
    const memory = process.memoryUsage();
    const payload: Heartbeat = {
      process: this.process,
      host: hostname(),
      pid: process.pid,
      at: new Date().toISOString(),
      startedAt: this.startedAt.toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
      rssBytes: memory.rss,
      heapUsedBytes: memory.heapUsed,
      version: process.env.APP_VERSION ?? 'unknown',
    };

    try {
      await this.redis.set(
        this.key,
        JSON.stringify(payload),
        'EX',
        TTL_SECONDS,
      );
    } catch (error) {
      // Never fatal. A process that cannot report is still a process that
      // works, and the missing key already says what went wrong.
      this.logger.warn(`Heartbeat write failed: ${(error as Error).message}`);
    }
  }
}
