import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import type { SessionConfig } from '../../config/configuration.js';
import {
  Subscription,
  tierOfBillingPlan,
  User,
} from '../../database/entities/index.js';
import { mailMessage } from '../mail/mail-job.js';
import { MailQueue } from '../mail/mail-queue.service.js';
import { planExpiringEmail } from '../mail/templates/satsy-emails.js';
import { GRACE_PERIOD_DAYS } from '../users/plan.js';

import { PlanReminderQueue } from './plan-reminder-queue.service.js';
import { reminderStage, type PlanReminderJob } from './plan-reminder-window.js';

const SWEEP_INTERVAL_MS = 15 * 60 * 1000;
const DAY_MS = 86_400_000;

/** F11 §4: the first reminder three days out, the second on the last day. */
const FIRST_REMINDER_DAYS = 3;

/**
 * F11 §4 has no automatic renewal, so a plan that nobody is reminded about is
 * a plan that quietly ends. Runs in the scheduler only.
 *
 * Each notice is keyed by the expiry it is about: paying moves `plan_expires_at`
 * and so arms the reminders again for the new period, while the 15-minute re-run
 * inside one window sends nothing new. Calendar-day windows follow the user timezone.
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
    private readonly chat: PlanReminderQueue,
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
      .andWhere("user.account_kind = 'personal'")
      .andWhere("user.plan IN ('small', 'pro', 'max')")
      .andWhere('user.plan_expires_at >= :since', {
        since: new Date(now.getTime() - DAY_MS),
      })
      .andWhere('user.plan_expires_at <= :until', {
        until: new Date(now.getTime() + (FIRST_REMINDER_DAYS + 1) * DAY_MS),
      })
      .getMany();

    const accounts = users.map((user) => ({
      user,
      tier: user.plan as PlanReminderJob['tier'],
      expiresAt: user.planExpiresAt!,
    }));
    // A cancelled plan can expire at local midnight before this sweep runs.
    // Its subscription retains the end date after retention downgrades the user.
    const ended = await this.source
      .getRepository(Subscription)
      .createQueryBuilder('subscription')
      .innerJoinAndSelect('subscription.user', 'user')
      .where('user.deleted_at IS NULL')
      .andWhere("user.account_kind = 'personal' AND user.plan = 'free'")
      .andWhere(
        'subscription.current_period_end >= :since AND subscription.current_period_end <= :now',
        { since: new Date(now.getTime() - DAY_MS), now },
      )
      .getMany();
    for (const subscription of ended) {
      if (subscription.user)
        accounts.push({
          user: subscription.user,
          tier: tierOfBillingPlan(subscription.plan),
          expiresAt: subscription.currentPeriodEnd,
        });
    }
    for (const account of accounts) {
      try {
        await this.remind(account, now);
      } catch (error) {
        this.logger.warn(
          `Plan reminder for user ${account.user.id} was not queued: ${String(error)}`,
        );
      }
    }
  }

  private async remind(
    {
      user,
      tier,
      expiresAt,
    }: { user: User; tier: PlanReminderJob['tier']; expiresAt: Date },
    now: Date,
  ): Promise<void> {
    const stage = reminderStage(expiresAt, now, user.timezone);
    if (!stage) return;
    const name = user.displayName?.trim() || 'kamu';
    const renewUrl = new URL('/langganan', this.webAppUrl).toString();
    const email = planExpiringEmail({
      name,
      timeZone: user.timezone,
      tier,
      expiresAt,
      now,
      graceDays:
        user.planCanceledAt || user.plan === 'free' ? 0 : GRACE_PERIOD_DAYS,
      renewUrl,
    });
    // A failed connector never prevents the required email, and vice versa.
    const results = await Promise.allSettled([
      this.mail.enqueueOnce(
        {
          ...mailMessage(user.email, email, 'plan-expiring'),
          subscriptionReminder: {
            userId: user.id,
            tier,
            expiresAt: expiresAt.toISOString(),
            stage,
          },
        },
        `plan-expiring:${user.id}:${expiresAt.getTime()}:${stage}`,
      ),
      this.chat.enqueue({
        userId: user.id,
        tier,
        expiresAt: expiresAt.toISOString(),
        stage,
      }),
    ]);
    for (const result of results)
      if (result.status === 'rejected')
        this.logger.warn(
          `Plan reminder delivery for ${user.id} could not be queued: ${String(result.reason)}`,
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
