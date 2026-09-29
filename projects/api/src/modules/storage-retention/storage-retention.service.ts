import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource, In, IsNull, LessThanOrEqual, Not } from 'typeorm';
import type { SessionConfig } from '../../config/configuration.js';
import {
  Attachment,
  User,
  type UserPlan,
} from '../../database/entities/index.js';
import { ObjectStorage } from '../attachments/object-storage.js';
import { DeliveryService } from '../delivery/delivery.service.js';
import { mailMessage, type MailMessage } from '../mail/mail-job.js';
import { MailQueue } from '../mail/mail-queue.service.js';
import {
  planEndedEmail,
  storagePurgeTomorrowEmail,
} from '../mail/templates/satsy-emails.js';
import { GRACE_PERIOD_DAYS, PLAN_LIMITS, planTier } from '../users/plan.js';
import { storageRetentionCopy } from './storage-retention.copy.js';
import { STORAGE_FINAL_WARNING_DAYS } from './storage-retention.policy.js';
import { freePlanPurgeDate, storageUsedBytes } from './storage-usage.js';

const SWEEP_INTERVAL_MS = 60 * 60 * 1000;

@Injectable()
export class StorageRetentionService
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(StorageRetentionService.name);
  private timer: NodeJS.Timeout | undefined;
  private sweeping = false;
  private readonly webAppUrl: string;

  constructor(
    private readonly source: DataSource,
    private readonly storage: ObjectStorage,
    private readonly delivery: DeliveryService,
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
    await this.startExpiredRetentions(now);
    await this.sendInitialWarnings(now);
    await this.sendFinalWarnings(now);
    await this.purgeDueStorage(now);
  }

  private async runSafely(): Promise<void> {
    if (this.sweeping) return;
    this.sweeping = true;

    try {
      await this.sweep();
    } catch (error) {
      this.logger.error(
        'Storage retention sweep failed',
        error instanceof Error ? error.stack : String(error),
      );
    } finally {
      this.sweeping = false;
    }
  }

  private async startExpiredRetentions(now: Date): Promise<void> {
    const cutoff = new Date(now.getTime() - GRACE_PERIOD_DAYS * 86_400_000);
    const users = await this.source
      .getRepository(User)
      .createQueryBuilder('user')
      .where('user.deleted_at IS NULL')
      .andWhere("user.account_kind = 'personal'")
      .andWhere("user.plan IN ('small', 'pro', 'max')")
      .andWhere('user.plan_expires_at IS NOT NULL')
      .andWhere(
        '(user.plan_expires_at <= :cutoff OR (user.plan_canceled_at IS NOT NULL AND user.plan_expires_at <= :now))',
        { cutoff, now },
      )
      .getMany();

    for (const user of users) {
      const ended = await this.source.transaction(async (manager) => {
        const current = await manager.getRepository(User).findOneOrFail({
          where: { id: user.id },
          lock: { mode: 'pessimistic_write' },
        });
        if (current.plan === 'free' || planTier(current, now) !== 'free')
          return null;
        const previous = {
          plan: current.plan as Exclude<UserPlan, 'free'>,
          expiresAt: current.planExpiresAt,
        };

        current.plan = 'free';
        current.planExpiresAt = null;
        current.planCanceledAt = null;
        current.storagePurgeAt =
          current.storagePurgeAt ??
          (await freePlanPurgeDate(manager, current.id, now));
        current.storagePurgeWarnedAt = null;
        current.storagePurgeFinalWarningAt = null;
        await manager.getRepository(User).save(current);
        return { user: current, ...previous };
      });
      if (ended) await this.sendPlanEnded(ended);
    }
  }

  /** After commit, so it never announces a downgrade that rolled back. */
  private async sendPlanEnded({
    user,
    plan,
    expiresAt,
  }: {
    user: User;
    plan: Exclude<UserPlan, 'free'>;
    expiresAt: Date | null;
  }): Promise<void> {
    const email = planEndedEmail({
      name: user.displayName?.trim() || 'kamu',
      timeZone: user.timezone,
      previous: plan,
      filesPurgeAt: user.storagePurgeAt,
      subscribeUrl: new URL('/langganan', this.webAppUrl).toString(),
    });
    await this.sendMail(
      mailMessage(user.email, email, 'plan-ended'),
      `plan-ended:${user.id}:${expiresAt?.getTime() ?? 'none'}`,
    );
  }

  private async sendInitialWarnings(now: Date): Promise<void> {
    const users = await this.source.getRepository(User).find({
      where: {
        accountKind: 'personal',
        plan: 'free',
        storagePurgeAt: Not(IsNull()),
        storagePurgeWarnedAt: IsNull(),
      },
    });

    for (const user of users) {
      const delivered = await this.warn(
        user,
        storageRetentionCopy(user, user.storagePurgeAt!).started,
        'storage-retention-started',
      );
      if (!delivered) continue;
      await this.source
        .getRepository(User)
        .update(
          { id: user.id, storagePurgeWarnedAt: IsNull() },
          { storagePurgeWarnedAt: now },
        );
    }
  }

  private async sendFinalWarnings(now: Date): Promise<void> {
    const warningCutoff = new Date(
      now.getTime() + STORAGE_FINAL_WARNING_DAYS * 86_400_000,
    );
    const users = await this.source.getRepository(User).find({
      where: {
        accountKind: 'personal',
        plan: 'free',
        storagePurgeAt: LessThanOrEqual(warningCutoff),
        storagePurgeFinalWarningAt: IsNull(),
      },
    });

    for (const user of users) {
      if (!user.storagePurgeAt || user.storagePurgeAt <= now) continue;
      // Deletion cannot be undone, so the email goes out whether or not the
      // chat does. Its own key keeps the hourly retries of a failed chat
      // delivery from mailing again.
      await this.sendMail(
        mailMessage(
          user.email,
          storagePurgeTomorrowEmail({
            name: user.displayName?.trim() || 'kamu',
            timeZone: user.timezone,
            purgeAt: user.storagePurgeAt,
            filesUrl: new URL('/file', this.webAppUrl).toString(),
          }),
          'storage-purge-final',
        ),
        `storage-purge-final:${user.id}:${user.storagePurgeAt.getTime()}`,
      );
      const delivered = await this.warn(
        user,
        storageRetentionCopy(user, user.storagePurgeAt).final,
        'storage-retention-final',
      );
      if (!delivered) continue;
      await this.source
        .getRepository(User)
        .update(
          { id: user.id, storagePurgeFinalWarningAt: IsNull() },
          { storagePurgeFinalWarningAt: now },
        );
    }
  }

  private async sendMail(message: MailMessage, key: string): Promise<void> {
    try {
      await this.mail.enqueueOnce(message, key);
    } catch (error) {
      this.logger.warn(`Mail ${key} was not queued: ${String(error)}`);
    }
  }

  private async warn(user: User, text: string, kind: string): Promise<boolean> {
    try {
      await this.delivery.deliver(user, {
        text,
        idempotencyKey: `${kind}:${user.id}:${user.storagePurgeAt!.toISOString()}`,
      });
      return true;
    } catch (error) {
      this.logger.warn(
        `Could not deliver storage warning to ${user.id}: ${String(error)}`,
      );
      return false;
    }
  }

  private async purgeDueStorage(now: Date): Promise<void> {
    const users = await this.source.getRepository(User).find({
      where: {
        accountKind: 'personal',
        plan: 'free',
        storagePurgeAt: LessThanOrEqual(now),
      },
    });

    for (const user of users) await this.purgeUser(user.id, now);
  }

  /**
   * Deletes the oldest files until what is left fits in Free's allowance.
   *
   * Not everything: Free keeps files too, and a deadline that was about being
   * over the line is met the moment the account is under it. Someone who
   * cleaned up in the meantime loses nothing at all. Oldest first, because
   * that is the rule a person can predict and was told about in advance.
   */
  private async purgeUser(userId: string, now: Date): Promise<void> {
    await this.source.transaction(async (manager) => {
      const user = await manager.getRepository(User).findOneOrFail({
        where: { id: userId },
        lock: { mode: 'pessimistic_write' },
      });
      if (
        user.plan !== 'free' ||
        !user.storagePurgeAt ||
        user.storagePurgeAt > now
      ) {
        return;
      }

      const limit = PLAN_LIMITS.free.storageBytes;
      const removed = new Set<string>();

      if ((await storageUsedBytes(manager, userId)) > limit) {
        const workspaces = await manager.query<{ workspace_user_id: string }[]>(
          `SELECT workspace_user_id FROM groups WHERE owner_user_id = $1
           AND workspace_user_id IS NOT NULL`,
          [userId],
        );
        const principalIds = [userId, ...workspaces.map((row) => row.workspace_user_id)];
        const attachments = await manager.getRepository(Attachment).find({
          where: { userId: In(principalIds), storageKey: Not(IsNull()) },
          order: { createdAt: 'ASC' },
          select: { storageKey: true },
        });

        for (const { storageKey } of attachments) {
          if (!storageKey || removed.has(storageKey)) continue;

          await this.storage.remove(storageKey);
          // Every row pointing at the object loses it, trashed copies included:
          // one upload deduplicated across messages is still one file.
          await manager
            .getRepository(Attachment)
            .createQueryBuilder()
            .update()
            .set({ storageKey: null, sizeBytes: '0', sha256: null })
            .where('user_id IN (:...principalIds) AND storage_key = :storageKey', {
              principalIds,
              storageKey,
            })
            .execute();
          removed.add(storageKey);

          if ((await storageUsedBytes(manager, userId)) <= limit) break;
        }
      }

      user.storagePurgeAt = null;
      user.storagePurgeWarnedAt = null;
      user.storagePurgeFinalWarningAt = null;
      await manager.getRepository(User).save(user);
      this.logger.log(
        `Deleted ${removed.size} stored object(s) for free user ${userId}`,
      );
    });
  }
}
