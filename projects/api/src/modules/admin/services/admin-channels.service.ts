import {
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Redis } from 'ioredis';
import { DataSource } from 'typeorm';
import type { ChannelsConfig } from '../../../config/configuration.js';
import { REDIS_CLIENT } from '../../../services/redis/redis.module.js';

/**
 * §6.2. The channels screen is needed most while a channel is down, so a dead
 * upstream must return "dead" quickly rather than hold the request open.
 */
const UPSTREAM_TIMEOUT_MS = 3000;

interface TelegramEnvelope<T> {
  ok: boolean;
  result?: T;
  description?: string;
}

export interface WahaSessionStatus {
  name: string;
  status: string;
  me?: { id: string; pushName?: string } | null;
}

@Injectable()
export class AdminChannelsService {
  private readonly channels: ChannelsConfig;

  constructor(
    private readonly source: DataSource,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    config: ConfigService,
  ) {
    this.channels = config.getOrThrow<ChannelsConfig>('channels');
  }

  /** §4.4. Bot identity, webhook state, and the traffic that actually moved. */
  async telegram() {
    const [me, webhook] = await Promise.all([
      this.telegramCall<{ id: number; username?: string; first_name: string }>(
        'getMe',
      ),
      this.telegramCall<{
        url: string;
        pending_update_count: number;
        last_error_date?: number;
        last_error_message?: string;
      }>('getWebhookInfo'),
    ]);

    const [volume, links] = await Promise.all([
      this.hourlyVolume('telegram'),
      this.activeLinks('telegram'),
    ]);

    return {
      configured: Boolean(this.channels.telegramBotToken),
      me: me.ok ? me.value : null,
      error: me.ok ? null : me.error,
      webhook: webhook.ok ? webhook.value : null,
      volume,
      activeLinks: links,
    };
  }

  /** §4.4. Session, pacing headroom, and whether the outage notice is running. */
  async whatsapp() {
    const session = await this.wahaCall<WahaSessionStatus>(
      `/api/sessions/${this.session}`,
    );

    const number = this.channels.whatsappPoolNumber ?? 'unknown';
    const [hourly, daily, outageStartedAt, pairedAt, volume, links] =
      await Promise.all([
        this.counter(`wa:count:h:${number}:${hourBucket()}`),
        this.counter(`wa:count:d:${number}:${dayBucket()}`),
        this.redis.get('whatsapp:outage:started-at').catch(() => null),
        this.redis.get('whatsapp:outage:paired-at').catch(() => null),
        this.hourlyVolume('whatsapp'),
        this.activeLinks('whatsapp'),
      ]);

    return {
      configured: Boolean(this.channels.wahaApiKey),
      session: session.ok ? session.value : null,
      error: session.ok ? null : session.error,
      number,
      pacer: {
        hourly,
        hourlySoftLimit: this.channels.whatsappHourlySoftLimit ?? 40,
        daily,
        dailySoftLimit: this.channels.whatsappDailySoftLimit ?? 500,
        enforced: this.channels.whatsappLimitEnforce ?? false,
      },
      outage: {
        active: Boolean(outageStartedAt),
        startedAt: outageStartedAt,
        pairedAt,
      },
      volume,
      activeLinks: links,
    };
  }

  /**
   * §4.4. Shown in the admin app so re-pairing does not mean opening WAHA's
   * own dashboard, which has no access control of its own.
   */
  async whatsappQr(): Promise<{ mimeType: string; base64: string }> {
    const result = await this.wahaCall<{ mimetype: string; data: string }>(
      `/api/${this.session}/auth/qr?format=image`,
    );

    if (!result.ok) {
      throw new ServiceUnavailableException(result.error);
    }

    return { mimeType: result.value.mimetype, base64: result.value.data };
  }

  async restartWhatsapp(): Promise<void> {
    const result = await this.wahaCall(
      `/api/sessions/${this.session}/restart`,
      'POST',
    );

    if (!result.ok) {
      throw new ServiceUnavailableException(result.error);
    }
  }

  /** Inbound and outbound per hour for the last 24 hours. Counts only. */
  private async hourlyVolume(channel: string) {
    return this.source.query<
      { hour: string; inbound: string; outbound: string }[]
    >(
      `SELECT date_trunc('hour', created_at) AS hour,
              count(*) FILTER (WHERE direction = 'inbound')::text AS inbound,
              count(*) FILTER (WHERE direction = 'outbound')::text AS outbound
         FROM messages
        WHERE channel = $1 AND created_at > now() - interval '24 hours'
        GROUP BY 1 ORDER BY 1`,
      [channel],
    );
  }

  private async activeLinks(channel: string): Promise<number> {
    const [row] = await this.source.query<{ count: string }[]>(
      `SELECT count(*)::text AS count FROM channel_links
        WHERE channel = $1 AND is_active`,
      [channel],
    );

    return Number(row?.count ?? 0);
  }

  private async counter(key: string): Promise<number> {
    const raw = await this.redis.get(key).catch(() => null);

    return Number(raw ?? 0);
  }

  private get session(): string {
    return this.channels.wahaSession ?? 'default';
  }

  private async telegramCall<T>(method: string): Promise<Result<T>> {
    if (!this.channels.telegramBotToken) {
      return { ok: false, error: 'TELEGRAM_BOT_TOKEN tidak dikonfigurasi' };
    }

    try {
      const response = await fetch(
        `https://api.telegram.org/bot${this.channels.telegramBotToken}/${method}`,
        { signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS) },
      );
      const body = (await response.json()) as TelegramEnvelope<T>;

      return body.ok && body.result !== undefined
        ? { ok: true, value: body.result }
        : { ok: false, error: body.description ?? `HTTP ${response.status}` };
    } catch (error) {
      // The token is in the URL, so the URL never goes into the message.
      return { ok: false, error: describe(error) };
    }
  }

  private async wahaCall<T>(
    path: string,
    method: 'GET' | 'POST' = 'GET',
  ): Promise<Result<T>> {
    if (!this.channels.wahaApiKey) {
      return { ok: false, error: 'WAHA_API_KEY tidak dikonfigurasi' };
    }

    try {
      const response = await fetch(
        new URL(path, this.channels.wahaUrl ?? 'http://localhost:3200'),
        {
          method,
          headers: {
            'X-Api-Key': this.channels.wahaApiKey,
            'Content-Type': 'application/json',
          },
          ...(method === 'POST' ? { body: '{}' } : {}),
          signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
          redirect: 'error',
        },
      );

      if (!response.ok) {
        return { ok: false, error: `WAHA HTTP ${response.status}` };
      }

      return { ok: true, value: (await response.json()) as T };
    } catch (error) {
      return { ok: false, error: describe(error) };
    }
  }
}

type Result<T> = { ok: true; value: T } | { ok: false; error: string };

function describe(error: unknown): string {
  if (error instanceof Error && error.name === 'TimeoutError') {
    return `Tidak menjawab dalam ${UPSTREAM_TIMEOUT_MS} ms`;
  }

  return error instanceof Error ? error.message : 'Permintaan gagal';
}

/** Mirrors `WhatsAppPacer`'s buckets, which follow the container's clock. */
function hourBucket(at = new Date()): string {
  return `${dayBucket(at)}${pad(at.getHours())}`;
}

function dayBucket(at = new Date()): string {
  return `${at.getFullYear()}${pad(at.getMonth() + 1)}${pad(at.getDate())}`;
}

function pad(value: number): string {
  return value.toString().padStart(2, '0');
}
