import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import type { ChannelsConfig } from '../../../config/configuration.js';
import { WAHA_QUEUE } from '../../queue/queue.module.js';

/**
 * Paces outbound WhatsApp messages and meters how many go out (F12 §6).
 *
 * The pacing has to be serialised *per number*, which is why this lives in
 * Redis rather than in a `setTimeout`. Three processes send on the same number
 * — `gateway` replies, `agent-worker` answers, `scheduler` fires reminders —
 * and ten of them sleeping 1–4 seconds in parallel all fire at the same
 * instant, which is precisely the burst the delay exists to prevent. The
 * script below advances a shared "next allowed send" clock atomically, so
 * concurrent senders queue up behind each other instead.
 *
 * It never withholds a message. The hourly and daily numbers in F12 §4 are a
 * model with no field data behind them, and this is what collects that data
 * before the limits are made binding; crossing one only produces a warning.
 * `whatsappLimitEnforce` marks where the withholding will go.
 */

/** KEYS: clock, hourly counter, daily counter. ARGV: now, gap. */
const RESERVE_SLOT = `
local now = tonumber(ARGV[1])
local gap = tonumber(ARGV[2])
local allowed = tonumber(redis.call('GET', KEYS[1]) or '0')
if allowed < now then allowed = now end
local ttl = allowed + gap - now + 60000
if ttl < 60000 then ttl = 60000 end
redis.call('SET', KEYS[1], allowed + gap, 'PX', ttl)
local hourly = redis.call('INCR', KEYS[2])
if hourly == 1 then redis.call('EXPIRE', KEYS[2], 7200) end
local daily = redis.call('INCR', KEYS[3])
if daily == 1 then redis.call('EXPIRE', KEYS[3], 172800) end
return { allowed - now, hourly, daily }
`;

const COMMAND = 'satsyWaReserveSlot';

export interface PaceDecision {
  /** How long the caller must wait before sending. */
  waitMs: number;
  hourly: number;
  daily: number;
}

@Injectable()
export class WhatsAppPacer {
  private readonly logger = new Logger(WhatsAppPacer.name);
  private readonly config: ChannelsConfig;
  private defined = false;

  constructor(
    @InjectQueue(WAHA_QUEUE) private readonly queue: Queue,
    config: ConfigService,
  ) {
    this.config = config.getOrThrow<ChannelsConfig>('channels');
  }

  /** Reserves a slot, waits for it, and reports the usage it produced. */
  async pace(number: string): Promise<PaceDecision | null> {
    const decision = await this.reserve(number);
    if (!decision) return null;
    this.report(number, decision);
    if (decision.waitMs > 0) await delay(decision.waitMs);
    return decision;
  }

  /**
   * Redis being unreachable must not stop WhatsApp from answering. This
   * feature is deliberately incapable of withholding a message, so failing
   * closed here would mean the one component that never blocks anything
   * becomes the reason the channel goes silent.
   */
  async reserve(number: string): Promise<PaceDecision | null> {
    try {
      const client = await this.queue.getBackend().client;
      if (!this.defined) {
        client.defineCommand(COMMAND, { numberOfKeys: 3, lua: RESERVE_SLOT });
        this.defined = true;
      }
      const now = Date.now();
      const raw = (await client.runCommand(COMMAND, [
        `wa:pace:${number}`,
        `wa:count:h:${number}:${hourBucket()}`,
        `wa:count:d:${number}:${dayBucket()}`,
        now,
        this.gap(),
      ])) as [number, number, number];
      return { waitMs: Number(raw[0]), hourly: Number(raw[1]), daily: Number(raw[2]) };
    } catch (error) {
      this.logger.warn(
        `Pacing unavailable, sending without a gap: ${(error as Error).message}`,
      );
      return null;
    }
  }

  private report(number: string, decision: PaceDecision): void {
    const hourly = this.config.whatsappHourlySoftLimit ?? 40;
    const daily = this.config.whatsappDailySoftLimit ?? 500;
    if (decision.daily === daily + 1) {
      this.logger.warn(
        `${number} passed ${daily} outbound messages today — F12 §4 treats that as the daily ceiling. Nothing was withheld.`,
      );
    }
    if (decision.hourly === hourly + 1) {
      this.logger.warn(
        `${number} passed ${hourly} outbound messages this hour — throttling is reported above ~60/hour. Nothing was withheld.`,
      );
    }
  }

  private gap(): number {
    const min = this.config.whatsappPaceMinMs ?? 1000;
    const max = Math.max(min, this.config.whatsappPaceMaxMs ?? 4000);
    return min + Math.floor(Math.random() * (max - min + 1));
  }
}

/**
 * Buckets follow the container's clock, which every satsy container sets to
 * Asia/Jakarta. "500 a day" should mean the day the operator is living in.
 */
function hourBucket(at = new Date()): string {
  return `${dayBucket(at)}${pad(at.getHours())}`;
}

function dayBucket(at = new Date()): string {
  return `${at.getFullYear()}${pad(at.getMonth() + 1)}${pad(at.getDate())}`;
}

function pad(value: number): string {
  return value.toString().padStart(2, '0');
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export const __test = { hourBucket, dayBucket };
