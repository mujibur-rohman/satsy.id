import { InjectQueue } from '@nestjs/bullmq';
import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Queue } from 'bullmq';
import { DataSource } from 'typeorm';
import type {
  ChannelsConfig,
  SessionConfig,
} from '../../../config/configuration.js';
import { ChannelLink, User } from '../../../database/entities/index.js';
import { mailMessage } from '../../mail/mail-job.js';
import { MailQueue } from '../../mail/mail-queue.service.js';
import { whatsappDisconnectedEmail } from '../../mail/templates/satsy-emails.js';
import { MAIL_QUEUE } from '../../queue/queue.module.js';
import { ChannelRegistry } from '../channel-registry.js';

const CHECK_INTERVAL_MS = 5 * 60_000;

/** F12 §1: service must not be gone for longer than this before users hear why. */
export const OUTAGE_NOTICE_AFTER_MS = 15 * 60_000;

/**
 * Session states that need a person to act. F12 §8 reads a paired session
 * falling back to SCAN_QR_CODE as the number being logged out or banned.
 * "WAHA unavailable" is deliberately absent: that is our container, not Meta,
 * and it is fixed without the user doing anything.
 */
const LOST_STATES = new Set(['SCAN_QR_CODE', 'FAILED']);

const PAIRED_KEY = 'whatsapp:outage:paired-at';
const OUTAGE_KEY = 'whatsapp:outage:started-at';

/**
 * Emails the users who talk to Satsy only through WhatsApp when the number
 * stops working (F01 §7, F12 §8). They cannot be told on the number that is
 * gone, and must not be messaged first from another one.
 *
 * Runs in the scheduler only. State lives in Redis so a restart mid-outage
 * neither forgets the outage nor starts its 15 minutes again.
 */
@Injectable()
export class WhatsAppOutageService
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(WhatsAppOutageService.name);
  private readonly enabled: boolean;
  private readonly webAppUrl: string;
  private timer: NodeJS.Timeout | undefined;
  private checking = false;

  constructor(
    private readonly channels: ChannelRegistry,
    private readonly source: DataSource,
    private readonly mail: MailQueue,
    @InjectQueue(MAIL_QUEUE) private readonly queue: Queue,
    config: ConfigService,
  ) {
    this.enabled = Boolean(config.getOrThrow<ChannelsConfig>('channels').wahaApiKey);
    this.webAppUrl = config.getOrThrow<SessionConfig>('session').webAppUrl;
  }

  onApplicationBootstrap(): void {
    if (!this.enabled) return;
    this.timer = setInterval(() => void this.runSafely(), CHECK_INTERVAL_MS);
    this.timer.unref();
  }

  onApplicationShutdown(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /** Returns how many users were emailed on this check. */
  async check(now = new Date()): Promise<number> {
    const adapter = this.channels.get('whatsapp');
    if (!adapter) return 0;
    const health = await adapter.health();
    const redis = await this.queue.getBackend().client;

    if (health.connected) {
      await redis.set(PAIRED_KEY, now.getTime());
      await redis.del(OUTAGE_KEY);
      return 0;
    }
    if (!LOST_STATES.has(health.detail ?? '')) return 0;
    // Never paired: this is setup, not an outage.
    if (!(await redis.get(PAIRED_KEY))) return 0;

    const started = await redis.get(OUTAGE_KEY);
    if (!started) {
      await redis.set(OUTAGE_KEY, now.getTime());
      this.logger.warn(`WhatsApp session is ${health.detail}; users are emailed if it lasts 15 minutes`);
      return 0;
    }
    const startedAt = Number(started);
    if (now.getTime() - startedAt < OUTAGE_NOTICE_AFTER_MS) return 0;

    return this.notify(startedAt);
  }

  private async notify(outageStartedAt: number): Promise<number> {
    const users = await this.source
      .getRepository(User)
      .createQueryBuilder('user')
      .innerJoin(
        ChannelLink,
        'link',
        "link.user_id = user.id AND link.channel = 'whatsapp' AND link.is_active",
      )
      .where("user.primary_channel = 'whatsapp'")
      .andWhere('user.deleted_at IS NULL')
      .getMany();

    const settingsUrl = new URL('/pengaturan', this.webAppUrl).toString();
    let queued = 0;
    for (const user of users) {
      const email = whatsappDisconnectedEmail({
        name: user.displayName?.trim() || 'kamu',
        timeZone: user.timezone,
        settingsUrl,
      });
      try {
        const sent = await this.mail.enqueueOnce(
          mailMessage(user.email, email, 'whatsapp-disconnected'),
          `whatsapp-disconnected:${user.id}:${outageStartedAt}`,
        );
        if (sent) queued += 1;
      } catch (error) {
        this.logger.warn(
          `WhatsApp outage email for user ${user.id} was not queued: ${String(error)}`,
        );
      }
    }
    if (queued) this.logger.warn(`WhatsApp outage: emailed ${queued} WhatsApp-only user(s)`);
    return queued;
  }

  private async runSafely(): Promise<void> {
    if (this.checking) return;
    this.checking = true;

    try {
      await this.check();
    } catch (error) {
      this.logger.error(
        'WhatsApp outage check failed',
        error instanceof Error ? error.stack : String(error),
      );
    } finally {
      this.checking = false;
    }
  }
}
