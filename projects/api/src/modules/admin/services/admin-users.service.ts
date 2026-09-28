import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { User } from '../../../database/entities/index.js';
import { ChannelLinkingService } from '../../channels/channel-linking.service.js';
import { DataPrivacyService } from '../../users/data-privacy.service.js';
import { PLAN_LIMITS, planTier } from '../../users/plan.js';
import { UsersRepository } from '../../users/users.repository.js';
import type {
  DeleteUserDto,
  GrantPlanDto,
  UserFilterDto,
} from '../dto/admin-query.dto.js';
import { AdminAuditService } from './admin-audit.service.js';

@Injectable()
export class AdminUsersService {
  constructor(
    private readonly source: DataSource,
    private readonly users: UsersRepository,
    private readonly linking: ChannelLinkingService,
    private readonly privacy: DataPrivacyService,
    private readonly audit: AdminAuditService,
  ) {}

  /**
   * §4.9. One page of the user list.
   *
   * `last_seen_at` is a column rather than a `MAX(messages.created_at)`
   * subquery for the same reason the column exists: fifty rows would mean
   * fifty scans of the largest table in the database.
   */
  async list(filter: UserFilterDto) {
    const query = this.source
      .createQueryBuilder(User, 'u')
      .where('u.deleted_at IS NULL')
      .andWhere("u.account_kind = 'personal'");

    if (filter.q) {
      // One parameter, three places it could match. The channel join is a
      // subquery so a user with two links is not returned twice.
      query.andWhere(
        `(u.email ILIKE :like
          OR u.display_name ILIKE :like
          OR CAST(u.id AS text) = :exact
          OR EXISTS (
            SELECT 1 FROM channel_links cl
             WHERE cl.user_id = u.id
               AND (cl.channel_username ILIKE :like OR cl.channel_user_id = :exact)
          ))`,
        { like: `%${filter.q}%`, exact: filter.q },
      );
    }
    if (filter.plan) query.andWhere('u.plan = :plan', { plan: filter.plan });
    if (filter.channel) {
      query.andWhere('u.primary_channel = :channel', {
        channel: filter.channel,
      });
    }
    if (filter.onboarded) {
      query.andWhere(
        filter.onboarded === 'true'
          ? 'u.onboarded_at IS NOT NULL'
          : 'u.onboarded_at IS NULL',
      );
    }
    if (filter.paused) {
      query.andWhere(
        filter.paused === 'true'
          ? 'u.reminders_paused_at IS NOT NULL'
          : 'u.reminders_paused_at IS NULL',
      );
    }
    if (filter.from) {
      query.andWhere('u.created_at >= :from', { from: new Date(filter.from) });
    }
    if (filter.to) {
      query.andWhere('u.created_at <= :to', { to: new Date(filter.to) });
    }

    const [rows, total] = await query
      .orderBy('u.created_at', 'DESC')
      .skip(filter.offset)
      .take(filter.limit)
      .getManyAndCount();

    const energy = await this.energyFor(rows.map((row) => row.id));

    return {
      total,
      page: filter.page,
      limit: filter.limit,
      rows: rows.map((user) => ({
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        plan: user.plan,
        effectivePlan: planTier(user),
        planExpiresAt: user.planExpiresAt,
        planCanceledAt: user.planCanceledAt,
        primaryChannel: user.primaryChannel,
        onboardedAt: user.onboardedAt,
        onboardingStep: user.onboardingStep,
        remindersPausedAt: user.remindersPausedAt,
        createdAt: user.createdAt,
        lastSeenAt: user.lastSeenAt,
        energySpent: energy.get(user.id) ?? 0,
        energyLimit: PLAN_LIMITS[planTier(user)].energyPerMonth,
      })),
    };
  }

  /**
   * §4.9. Counts, statuses, costs — never titles, bodies or message text.
   * Reading this page is itself recorded as `admin_read`, so §9 of the privacy
   * document can answer "whose data was looked at".
   */
  async detail(id: string, actor: string, ip?: string) {
    const user = await this.users.findById(id);

    if (!user || user.accountKind === 'group')
      throw new NotFoundException(`Pengguna ${id} tidak ditemukan`);

    await this.audit.record({
      actor,
      action: 'admin_read',
      userId: id,
      target: `user:${id}`,
      ipAddress: ip,
    });

    const [
      subscription,
      payments,
      links,
      calendar,
      energy,
      items,
      memories,
      files,
      folders,
      agent,
    ] = await Promise.all([
      this.source.query(
        `SELECT plan, status, price_idr AS "priceIdr",
                current_period_start AS "currentPeriodStart",
                current_period_end AS "currentPeriodEnd"
           FROM subscriptions WHERE user_id = $1`,
        [id],
      ),
      this.source.query(
        `SELECT id, plan, kind, status, amount_idr AS "amountIdr", method,
                gateway_order_id AS "gatewayOrderId",
                gateway_reference AS "gatewayReference",
                expires_at AS "expiresAt", paid_at AS "paidAt",
                created_at AS "createdAt"
           FROM payments WHERE user_id = $1
          ORDER BY created_at DESC LIMIT 50`,
        [id],
      ),
      this.source.query(
        `SELECT id, channel, channel_username AS "channelUsername",
                verified_at AS "verifiedAt", is_active AS "isActive",
                created_at AS "createdAt"
           FROM channel_links WHERE user_id = $1 ORDER BY created_at`,
        [id],
      ),
      this.source.query(
        `SELECT id, status, provider_account_email AS "providerAccountEmail",
                last_synced_at AS "lastSyncedAt",
                last_error_code AS "lastErrorCode",
                watch_expires_at AS "watchExpiresAt"
           FROM calendar_connections WHERE user_id = $1`,
        [id],
      ),
      this.source.query(
        `SELECT period, spent FROM energy_usage
          WHERE user_id = $1 ORDER BY period DESC LIMIT 6`,
        [id],
      ),
      this.source.query(
        `SELECT kind, status, count(*)::text AS count FROM items
          WHERE user_id = $1 AND deleted_at IS NULL GROUP BY 1, 2`,
        [id],
      ),
      this.source.query(
        `SELECT kind, count(*)::text AS count FROM memories
          WHERE user_id = $1 GROUP BY 1`,
        [id],
      ),
      this.source.query(
        `SELECT count(*)::text AS files,
                COALESCE(sum(size_bytes), 0)::text AS bytes
           FROM attachments WHERE user_id = $1 AND deleted_at IS NULL`,
        [id],
      ),
      this.source.query(
        `SELECT count(*)::text AS count FROM folders WHERE user_id = $1`,
        [id],
      ),
      this.source.query(
        `SELECT count(*)::text AS turns,
                count(*) FILTER (WHERE failures > 0)::text AS failed,
                count(*) FILTER (WHERE completed_at IS NULL)::text AS pending
           FROM agent_turns
          WHERE user_id = $1 AND created_at > now() - interval '30 days'`,
        [id],
      ),
    ]);

    const [cost] = await this.source.query<
      { tokensIn: string; tokensOut: string; costMicroUsd: string }[]
    >(
      `SELECT COALESCE(sum(tokens_in), 0)::text AS "tokensIn",
              COALESCE(sum(tokens_out), 0)::text AS "tokensOut",
              COALESCE(sum(cost_micro_usd), 0)::text AS "costMicroUsd"
         FROM messages
        WHERE user_id = $1 AND created_at > now() - interval '30 days'`,
      [id],
    );

    const tier = planTier(user);

    return {
      profile: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        timezone: user.timezone,
        locale: user.locale,
        createdAt: user.createdAt,
        onboardedAt: user.onboardedAt,
        onboardingStep: user.onboardingStep,
        lastSeenAt: user.lastSeenAt,
        primaryChannel: user.primaryChannel,
        remindersPausedAt: user.remindersPausedAt,
      },
      plan: {
        plan: user.plan,
        effectivePlan: tier,
        limits: PLAN_LIMITS[tier],
        planExpiresAt: user.planExpiresAt,
        planCanceledAt: user.planCanceledAt,
        energyAnchorAt: user.energyAnchorAt,
        storagePurgeAt: user.storagePurgeAt,
        subscription: subscription[0] ?? null,
        payments,
      },
      channels: { links, calendar },
      usage: { energy, items, memories, files: files[0], folders: folders[0] },
      agent: { ...agent[0], ...cost },
    };
  }

  async auditFor(id: string, limit: number) {
    return this.source.query(
      `SELECT id::text, actor, action, target, metadata,
              ip_address AS "ipAddress", created_at AS "createdAt"
         FROM audit_log WHERE user_id = $1
        ORDER BY created_at DESC LIMIT $2`,
      [id, limit],
    );
  }

  /**
   * §4.9. Compensation and beta testers.
   *
   * Days are added to whatever is left rather than replacing it, so granting
   * seven days to someone with twenty left does not take thirteen away.
   */
  async grantPlan(id: string, body: GrantPlanDto, actor: string, ip?: string) {
    const user = await this.users.findById(id);

    if (!user || user.accountKind === 'group')
      throw new NotFoundException(`Pengguna ${id} tidak ditemukan`);

    const now = new Date();
    const base =
      user.planExpiresAt && user.planExpiresAt > now ? user.planExpiresAt : now;
    const expiresAt =
      body.plan === 'free'
        ? null
        : new Date(base.getTime() + body.days * 86_400_000);

    const before = {
      plan: user.plan,
      planExpiresAt: user.planExpiresAt,
      planCanceledAt: user.planCanceledAt,
    };
    const after = {
      plan: body.plan,
      planExpiresAt: expiresAt,
      planCanceledAt: null,
    };

    // Audited before the write: an action nobody can review is worse than an
    // action that did not happen.
    await this.audit.record({
      actor,
      action: 'admin_action',
      userId: id,
      target: `user:${id}`,
      metadata: { op: 'grant_plan', reason: body.reason, before, after },
      ipAddress: ip,
    });

    await this.source.getRepository(User).update(id, {
      plan: body.plan,
      planExpiresAt: expiresAt,
      planCanceledAt: null,
    });

    return after;
  }

  async resumeReminders(
    id: string,
    reason: string,
    actor: string,
    ip?: string,
  ) {
    const user = await this.users.findById(id);

    if (!user || user.accountKind === 'group')
      throw new NotFoundException(`Pengguna ${id} tidak ditemukan`);

    await this.audit.record({
      actor,
      action: 'admin_action',
      userId: id,
      target: `user:${id}`,
      metadata: {
        op: 'resume_reminders',
        reason,
        before: { remindersPausedAt: user.remindersPausedAt },
      },
      ipAddress: ip,
    });

    await this.users.setRemindersPausedAt(id, null);
  }

  async unlinkChannel(
    id: string,
    linkId: string,
    reason: string,
    actor: string,
    ip?: string,
  ) {
    await this.audit.record({
      actor,
      action: 'admin_action',
      userId: id,
      target: `channel_link:${linkId}`,
      metadata: { op: 'unlink_channel', reason },
      ipAddress: ip,
    });

    // Through the service, so the same rules apply as when the user does it.
    await this.linking.unlink(id, linkId);
  }

  /**
   * §4.9. The same path a user's own deletion request takes, objects in S3
   * included. A second deletion route is a second set of rules to keep in
   * sync, and the one that gets forgotten is the one that leaves files behind.
   */
  async deleteAccount(
    id: string,
    body: DeleteUserDto,
    actor: string,
    ip?: string,
  ) {
    const user = await this.users.findById(id);

    if (!user || user.accountKind === 'group')
      throw new NotFoundException(`Pengguna ${id} tidak ditemukan`);

    if (body.confirmEmail !== user.email) {
      throw new BadRequestException(
        'Email konfirmasi tidak cocok dengan akun ini',
      );
    }

    await this.audit.record({
      actor,
      action: 'admin_action',
      userId: id,
      target: `user:${id}`,
      metadata: { op: 'delete_account', reason: body.reason },
      ipAddress: ip,
    });

    await this.privacy.deleteAccount(
      user,
      // The service asks for the phrase a *user* types; the admin screen asks
      // for the account's email instead, because an operator deleting the
      // wrong person is the failure this confirmation exists to prevent, and
      // a fixed phrase cannot catch it.
      user.locale === 'en-US' ? 'DELETE ACCOUNT' : 'HAPUS AKUN',
    );
  }

  /** Energy spent in the current month, for a page of users, in one query. */
  private async energyFor(ids: string[]): Promise<Map<string, number>> {
    if (ids.length === 0) return new Map();

    const rows = await this.source.query<{ userId: string; spent: number }[]>(
      `SELECT user_id AS "userId", spent FROM energy_usage
        WHERE user_id = ANY($1) AND period = date_trunc('month', now())::date`,
      [ids],
    );

    return new Map(rows.map((row) => [row.userId, Number(row.spent)]));
  }
}
