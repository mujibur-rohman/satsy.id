import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Redis } from 'ioredis';
import { DataSource } from 'typeorm';
import type {
  AdminConfig,
  AgentConfig,
  AppConfig,
  ChannelsConfig,
  SessionConfig,
} from '../../../config/configuration.js';
import { REDIS_CLIENT } from '../../../services/redis/redis.module.js';
import {
  HEARTBEAT_PREFIX,
  PROCESS_NAMES,
  type Heartbeat,
  type ProcessName,
} from '../../../services/heartbeat/heartbeat.service.js';

export type ProcessHealth = 'up' | 'stale' | 'down';

export interface ProcessStatus {
  process: ProcessName;
  status: ProcessHealth;
  instances: (Heartbeat & { ageSeconds: number })[];
}

const STALE_AFTER_SECONDS = 30;

/** Where `deploy/backup.sh` leaves its receipt (§5.6). */
const BACKUP_KEY = 'satsy:backup:last';

@Injectable()
export class AdminSystemService {
  constructor(
    private readonly source: DataSource,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    private readonly config: ConfigService,
  ) {}

  /**
   * §4.2. A process with no key at all is `down`; one whose newest beat is
   * older than two intervals is `stale`. The distinction matters: `stale`
   * usually means a blocked event loop, `down` means the container is gone,
   * and they are fixed differently.
   */
  async processes(): Promise<ProcessStatus[]> {
    const keys = await this.scan(`${HEARTBEAT_PREFIX}*`);
    const values = keys.length > 0 ? await this.redis.mget(keys) : [];
    const now = Date.now();

    const byProcess = new Map<
      ProcessName,
      (Heartbeat & { ageSeconds: number })[]
    >();

    for (const raw of values) {
      if (!raw) continue;
      let beat: Heartbeat;
      try {
        beat = JSON.parse(raw) as Heartbeat;
      } catch {
        continue;
      }
      const ageSeconds = Math.max(
        0,
        Math.round((now - new Date(beat.at).getTime()) / 1000),
      );
      const list = byProcess.get(beat.process) ?? [];
      list.push({ ...beat, ageSeconds });
      byProcess.set(beat.process, list);
    }

    return PROCESS_NAMES.map((name) => {
      const instances = byProcess.get(name) ?? [];
      const freshest = instances.reduce<number | null>(
        (min, one) =>
          min === null ? one.ageSeconds : Math.min(min, one.ageSeconds),
        null,
      );

      return {
        process: name,
        status:
          freshest === null
            ? ('down' as const)
            : freshest > STALE_AFTER_SECONDS
              ? ('stale' as const)
              : ('up' as const),
        instances,
      };
    });
  }

  /** §4.2. Query text only, never bound parameters — those carry user data. */
  async database() {
    const [size] = await this.source.query<{ bytes: string; pretty: string }[]>(
      `SELECT pg_database_size(current_database())::text AS bytes,
              pg_size_pretty(pg_database_size(current_database())) AS pretty`,
    );

    const tables = await this.source.query<
      { table: string; bytes: string; rows: string }[]
    >(`
      SELECT c.relname AS table,
             pg_total_relation_size(c.oid)::text AS bytes,
             COALESCE(s.n_live_tup, 0)::text AS rows
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        LEFT JOIN pg_stat_user_tables s ON s.relid = c.oid
       WHERE c.relkind = 'r' AND n.nspname = 'public'
       ORDER BY pg_total_relation_size(c.oid) DESC
       LIMIT 10
    `);

    const [connections] = await this.source.query<
      { active: string; idle: string; total: string; max: string }[]
    >(`
      SELECT count(*) FILTER (WHERE state = 'active')::text AS active,
             count(*) FILTER (WHERE state = 'idle')::text AS idle,
             count(*)::text AS total,
             current_setting('max_connections') AS max
        FROM pg_stat_activity
       WHERE datname = current_database()
    `);

    const [cache] = await this.source.query<{ ratio: number | null }[]>(`
      SELECT CASE WHEN sum(blks_hit) + sum(blks_read) = 0 THEN NULL
                  ELSE sum(blks_hit)::float / (sum(blks_hit) + sum(blks_read))
             END AS ratio
        FROM pg_stat_database WHERE datname = current_database()
    `);

    const longest = await this.source.query<
      { pid: number; seconds: number; state: string }[]
    >(`
      SELECT pid,
             EXTRACT(EPOCH FROM (now() - xact_start))::int AS seconds,
             state
        FROM pg_stat_activity
       WHERE datname = current_database() AND xact_start IS NOT NULL
       ORDER BY xact_start ASC
       LIMIT 5
    `);

    // Only available when the extension is installed; the screen degrades to
    // an empty list rather than a 500 when it is not.
    const slowQueries = await this.source
      .query<{ query: string; calls: string; meanMs: number }[]>(
        `
        SELECT query,
               calls::text AS calls,
               mean_exec_time AS "meanMs"
          FROM pg_stat_statements
         ORDER BY mean_exec_time DESC
         LIMIT 10
      `,
      )
      .catch(() => []);

    return {
      sizeBytes: size.bytes,
      sizePretty: size.pretty,
      tables,
      connections,
      cacheHitRatio: cache?.ratio ?? null,
      longestTransactions: longest,
      slowQueries,
      statStatementsAvailable: slowQueries.length > 0,
    };
  }

  /** §4.2. `INFO`, reduced to the numbers that decide whether Redis is in trouble. */
  async redisInfo() {
    const [memory, persistence, clients, keyspace] = await Promise.all([
      this.redis.info('memory'),
      this.redis.info('persistence'),
      this.redis.info('clients'),
      this.redis.info('keyspace'),
    ]);

    const parsed = {
      ...parseInfo(memory),
      ...parseInfo(persistence),
      ...parseInfo(clients),
    };

    const keys = Object.entries(parseInfo(keyspace))
      .filter(([name]) => name.startsWith('db'))
      .reduce((total, [, value]) => {
        const match = /keys=(\d+)/.exec(value);

        return total + (match ? Number(match[1]) : 0);
      }, 0);

    return {
      usedMemoryBytes: Number(parsed.used_memory ?? 0),
      usedMemoryHuman: parsed.used_memory_human ?? null,
      maxMemoryBytes: Number(parsed.maxmemory ?? 0),
      maxMemoryPolicy: parsed.maxmemory_policy ?? null,
      aofEnabled: parsed.aof_enabled === '1',
      rdbLastSaveAt: parsed.rdb_last_save_time
        ? new Date(Number(parsed.rdb_last_save_time) * 1000).toISOString()
        : null,
      connectedClients: Number(parsed.connected_clients ?? 0),
      keys,
    };
  }

  /** §4.2. Written by `deploy/backup.sh`; missing means it has never run since the last restart. */
  async backup() {
    const raw = await this.redis.get(BACKUP_KEY).catch(() => null);
    const last = raw
      ? (JSON.parse(raw) as {
          finishedAt: string;
          sizeBytes: number;
          file: string;
        })
      : null;

    return {
      last,
      ageHours: last
        ? Math.round(
            (Date.now() - new Date(last.finishedAt).getTime()) / 3_600_000,
          )
        : null,
    };
  }

  /**
   * §4.2. Read-only, and never a secret value. A configured key is reported as
   * present; what it is stays where it is.
   */
  runtimeConfig(): Record<string, unknown> {
    const app = this.config.getOrThrow<AppConfig>('app');
    const agent = this.config.getOrThrow<AgentConfig>('agent');
    const channels = this.config.getOrThrow<ChannelsConfig>('channels');
    const session = this.config.getOrThrow<SessionConfig>('session');
    const admin = this.config.getOrThrow<AdminConfig>('admin');

    return {
      nodeEnv: app.nodeEnv,
      version: process.env.APP_VERSION ?? 'unknown',
      agent: {
        provider: agent.provider,
        complexModel: agent.complexModel,
        degradedModel: agent.degradedModel,
        routerMode: agent.routerMode,
        routerPercent: agent.routerPercent,
        routerModel: agent.routerModel,
        transcribeModel: agent.transcribeModel,
        visionModel: agent.visionModel,
        embeddingModel: agent.embeddingModel,
        toolLogPayload: agent.toolLogPayload,
        maxOutputTokens: agent.maxOutputTokens,
      },
      whatsapp: {
        hourlySoftLimit: channels.whatsappHourlySoftLimit,
        dailySoftLimit: channels.whatsappDailySoftLimit,
        limitEnforce: channels.whatsappLimitEnforce,
        reminderInactivityDays: channels.reminderInactivityDays,
        session: channels.wahaSession,
      },
      session: { ttlDays: session.ttlDays },
      admin: {
        aiDailyBudgetUsd: admin.aiDailyBudgetUsd,
        usdIdrRate: admin.usdIdrRate,
        pricedModels: Object.keys(admin.aiPricing),
      },
      secrets: {
        openaiApiKey: present(agent.apiKey),
        kieApiKey: present(agent.kieApiKey),
        telegramBotToken: present(channels.telegramBotToken),
        wahaApiKey: present(channels.wahaApiKey),
        adminApiKey: present(admin.apiKey),
        adminApiKeyPrevious: present(admin.previousApiKey),
        alertTelegramChatId: present(admin.alertTelegramChatId),
      },
    };
  }

  private async scan(pattern: string): Promise<string[]> {
    const found: string[] = [];
    let cursor = '0';

    // SCAN, not KEYS. KEYS blocks the single Redis thread that every reminder
    // job is also waiting on.
    do {
      const [next, batch] = await this.redis.scan(
        cursor,
        'MATCH',
        pattern,
        'COUNT',
        100,
      );
      cursor = next;
      found.push(...batch);
    } while (cursor !== '0');

    return found;
  }
}

function parseInfo(raw: string): Record<string, string> {
  return Object.fromEntries(
    raw
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0 && !line.startsWith('#'))
      .map((line) => {
        const index = line.indexOf(':');

        return [line.slice(0, index), line.slice(index + 1)];
      }),
  );
}

function present(value: string | undefined): 'terpasang' | 'kosong' {
  return value ? 'terpasang' : 'kosong';
}
