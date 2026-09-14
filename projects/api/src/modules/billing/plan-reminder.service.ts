import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import type { SessionConfig } from '../../config/configuration.js';
import { User } from '../../database/entities/index.js';
import { mailMessage } from '../mail/mail-job.js';
import { MailQueue } from '../mail/mail-queue.service.js';
import {
  planExpiringEmail,
  trialEndingEmail,
} from '../mail/templates/satsy-emails.js';
import { GRACE_PERIOD_DAYS } from '../users/plan.js';

const SWEEP_INTERVAL_MS = 60 * 60 * 1000;
const DAY_MS = 86_400_000;

/** F11 §4: the first reminder three days out, the second on the last day. */
const FIRST_REMINDER_DAYS = 3;
const LAST_REMINDER_DAYS = 1;

/**
 * F11 §4 has no automatic renewal, so a plan that nobody is reminded about is
 * a plan that quietly ends. Runs in the scheduler only.
 *
 * Each email is keyed by the expiry it is about: paying moves `plan_expires_at`
 * and so arms the reminders again for the new period, while the hourly re-run
 * inside one window sends nothing new.
 */
@Injectable()
export class PlanReminderService
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(PlanReminderService.name);
  private readonly webAppUrl: string;
  private timer: NodeJS.Timeout | undefined;
  private sweeping = false;

  constructor(
    private readonly source: DataSource,
    private readonly mail: MailQueue,
    config: ConfigService,
  ) {
    this.webAppUrl = config.getOrThrow<SessionConfig>('session').webAppUrl;
  }

  async onApplicationBootstrap(): Promise<void> {
    await this.runSafely();
    this.timer = setInterval(() => void this.runSafely(), SWEEP_INTERVAL_MS);
    this.timer.unref();
  }

  onApplicationShutdown(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async sweep(now = new Date()): Promise<void> {
    const users = await this.source
      .getRepository(User)
      .createQueryBuilder('user')
      .where('user.deleted_at IS NULL')
      .andWhere("user.plan IN ('trial', 'pro', 'max')")
      .andWhere('user.plan_expires_at > :now', { now })
      .andWhere('user.plan_expires_at <= :until', {
        until: new Date(now.getTime() + FIRST_REMINDER_DAYS * DAY_MS),
      })
      .getMany();

    for (const user of users) {
      try {
        await this.remind(user, now);
      } catch (error) {
        this.logger.warn(
          `Plan reminder for user ${user.id} was not queued: ${String(error)}`,
        );
      }
    }
  }

  private async remind(user: User, now: Date): Promise<void> {
    const expiresAt = user.planExpiresAt!;
    const name = user.displayName?.trim() || 'kamu';
    const renewUrl = new URL('/langganan', this.webAppUrl).toString();

    if (user.plan === 'trial') {
      const email = trialEndingEmail({
        name,
        timeZone: user.timezone,
        expiresAt,
        now,
        subscribeUrl: renewUrl,
      });
      await this.mail.enqueueOnce(
        mailMessage(user.email, email, 'trial-ending'),
        `trial-ending:${user.id}:${expiresAt.getTime()}`,
      );
      return;
    }

    // Someone who cancelled already has the date in writing (BillingService.cancel).
    if (user.planCanceledAt || (user.plan !== 'pro' && user.plan !== 'max'))
      return;
    const stage =
      expiresAt.getTime() - now.getTime() <= LAST_REMINDER_DAYS * DAY_MS
        ? 'last'
        : 'first';
    const email = planExpiringEmail({
      name,
      timeZone: user.timezone,
      tier: user.plan,
      expiresAt,
      now,
      graceDays: GRACE_PERIOD_DAYS,
      renewUrl,
    });
    await this.mail.enqueueOnce(
      mailMessage(user.email, email, 'plan-expiring'),
      `plan-expiring:${user.id}:${expiresAt.getTime()}:${stage}`,
    );
  }

  private async runSafely(): Promise<void> {
    if (this.sweeping) return;
    this.sweeping = true;

    try {
      await this.sweep();
    } catch (error) {
      this.logger.error(
        'Plan reminder sweep failed',
        error instanceof Error ? error.stack : String(error),
      );
    } finally {
      this.sweeping = false;
    }
  }
}
