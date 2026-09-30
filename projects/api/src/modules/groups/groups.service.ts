import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { createHash, randomBytes } from 'node:crypto';
import { DataSource } from 'typeorm';
import type {
  AgentConfig,
  ChannelsConfig,
} from '../../config/configuration.js';
import { User } from '../../database/entities/index.js';
import { inTransaction } from '../../database/transaction-context.js';
import {
  ResponsesClient,
  type ToolDefinition,
} from '../agent/responses-client.js';
import { ChannelLinkingService } from '../channels/channel-linking.service.js';
import { ConversationsRepository } from '../conversations/conversations.repository.js';
import { ConversationQueue } from '../conversations/conversation-queue.service.js';
import { IngestQueue } from '../ingest/ingest-queue.service.js';
import { IngestService } from '../ingest/ingest.service.js';
import { EnergyService, energyCycle } from '../energy/energy.service.js';
import type { InboundMessage } from '../gateway/channel-adapter.js';
import { TelegramApi } from '../gateway/telegram/telegram-api.js';
import { WahaApi } from '../gateway/whatsapp/waha-api.js';
import { WahaAdapter } from '../gateway/whatsapp/waha.adapter.js';
import { planTier } from '../users/plan.js';
import { GROUPS_QUEUE } from '../queue/queue.module.js';

const ACTIVATION_MS = 10 * 60_000;
const GROUP_LIMIT = 3;
export const GROUP_TURNS_PER_CYCLE = 100;
export const MEMBER_TURNS_PER_DAY = 5;
const ACTIVATE = /^\/sambunggrup(?:@\w+)?\s+([A-F0-9]{12})$/i;

type GroupRow = {
  id: string;
  workspace_user_id: string | null;
  channel: 'telegram' | 'whatsapp';
  owner_user_id: string | null;
  channel_group_id: string;
  title: string | null;
  status: 'pending' | 'active' | 'left' | 'suspended';
  pending_expires_at: Date | null;
};
type GroupItem = {
  id: string;
  kind: 'reminder' | 'task' | 'event';
  title: string;
  body: string | null;
  due_at: Date | null;
  status: string;
};
type GroupAction = {
  action: 'create' | 'list' | 'done' | 'reply';
  kind: 'reminder' | 'task' | 'event' | null;
  title: string | null;
  body: string | null;
  due_at: string | null;
  target_id: string | null;
  reply: string | null;
};

const ACTION_TOOL: ToolDefinition = {
  type: 'function',
  name: 'group_action',
  strict: true,
  description:
    'Choose exactly one safe action for this group message. Never claim an item was saved unless action=create.',
  parameters: {
    type: 'object',
    additionalProperties: false,
    required: [
      'action',
      'kind',
      'title',
      'body',
      'due_at',
      'target_id',
      'reply',
    ],
    properties: {
      action: { type: 'string', enum: ['create', 'list', 'done', 'reply'] },
      kind: {
        type: ['string', 'null'],
        enum: ['reminder', 'task', 'event', null],
      },
      title: { type: ['string', 'null'] },
      body: { type: ['string', 'null'] },
      due_at: {
        type: ['string', 'null'],
        description:
          'ISO 8601 with timezone offset. Required for reminder or event.',
      },
      target_id: {
        type: ['string', 'null'],
        description: 'Exact item id from the group item list for done.',
      },
      reply: {
        type: ['string', 'null'],
        description: 'Short answer when action=reply.',
      },
    },
  },
};

/** Group activation, routing, and lifecycle. Active turns use the shared agent. */
@Injectable()
export class GroupsService {
  private readonly logger = new Logger(GroupsService.name);
  private readonly ai: AgentConfig;
  private readonly groupPrivacyConfirmed: boolean;
  private readonly whatsappGroupsEnabled: boolean;

  constructor(
    private readonly source: DataSource,
    private readonly telegram: TelegramApi,
    private readonly linking: ChannelLinkingService,
    private readonly energy: EnergyService,
    private readonly model: ResponsesClient,
    @InjectQueue(GROUPS_QUEUE) private readonly jobs: Queue,
    config: ConfigService,
    private readonly waha: WahaApi,
    private readonly wahaAdapter: WahaAdapter,
    private readonly conversations: ConversationsRepository,
    private readonly conversationQueue: ConversationQueue,
    private readonly ingestQueue: IngestQueue,
  ) {
    this.ai = config.getOrThrow<AgentConfig>('agent');
    const channels = config.getOrThrow<ChannelsConfig>('channels');
    this.groupPrivacyConfirmed = channels.telegramGroupPrivacyConfirmed;
    this.whatsappGroupsEnabled = channels.whatsappGroupsEnabled;
  }

  async requestActivation(
    user: User,
    channel: 'telegram' | 'whatsapp' = 'telegram',
  ): Promise<{
    code: string;
    expiresAt: string;
    botUrl: string;
    botContact?: string;
  }> {
    if (channel === 'telegram' && !this.groupPrivacyConfirmed)
      throw new ForbiddenException(
        'Aktivasi grup belum tersedia. Mode privasi bot Telegram perlu dikonfirmasi oleh operator.',
      );
    if (channel === 'whatsapp' && !this.whatsappGroupsEnabled)
      throw new ForbiddenException('Aktivasi grup WhatsApp belum tersedia.');
    if (planTier(user) !== 'max')
      throw new ForbiddenException('Grup tersedia untuk Max.');
    const links = await this.linking.listChannels(user.id);
    if (!links.some((link) => link.channel === channel && link.isActive)) {
      throw new BadRequestException(
        `Hubungkan ${channel === 'telegram' ? 'Telegram' : 'WhatsApp'} pribadi dahulu.`,
      );
    }
    const active = await this.source.query<{ count: string }[]>(
      `SELECT count(*)::text AS count FROM groups WHERE owner_user_id = $1 AND status = 'active'`,
      [user.id],
    );
    if (Number(active[0]?.count ?? 0) >= GROUP_LIMIT)
      throw new ForbiddenException('Batas grup Max sudah tercapai.');
    const me =
      channel === 'telegram'
        ? await this.telegram.getMe()
        : await this.waha.getMe();
    if (!me?.id) throw new BadRequestException('Identitas bot belum tersedia.');
    if (channel === 'telegram' && !('username' in me && me.username))
      throw new BadRequestException('Username bot Telegram belum tersedia.');
    const code = randomBytes(6).toString('hex').toUpperCase();
    const expiresAt = new Date(Date.now() + ACTIVATION_MS);
    await this.source.query(
      `INSERT INTO group_activation_requests(owner_user_id, code_hash, expires_at, channel) VALUES ($1, $2, $3, $4)`,
      [user.id, hash(code), expiresAt, channel],
    );
    return {
      code,
      expiresAt: expiresAt.toISOString(),
      botUrl:
        channel === 'telegram' && 'username' in me
          ? `https://t.me/${me.username}?startgroup=1`
          : '',
      ...(channel === 'whatsapp'
        ? { botContact: String(me.id).split('@')[0] }
        : {}),
    };
  }

  async list(ownerId: string) {
    return this.source.query(
      `SELECT id, channel, channel_group_id AS "channelGroupId", title, status,
              activated_at AS "activatedAt", left_at AS "leftAt"
         FROM groups WHERE owner_user_id = $1 ORDER BY joined_at DESC`,
      [ownerId],
    );
  }

  async items(ownerId: string, groupId: string) {
    const group = await this.ownedGroup(ownerId, groupId);
    return this.source.query(
      `SELECT id, kind, title, body, due_at AS "dueAt", status,
              "creatorName", created_at AS "createdAt"
       FROM (
         SELECT i.id, i.kind::text, i.title, i.body, i.due_at, i.status::text,
                gt.sender_name AS "creatorName", i.created_at
         FROM items i
         LEFT JOIN messages m ON m.id = i.source_message_id AND m.user_id = $1
         LEFT JOIN group_turns gt ON gt.group_id = $2
           AND gt.channel_message_id = m.channel_message_id
         WHERE i.user_id = $1 AND i.deleted_at IS NULL
           AND i.kind IN ('reminder', 'task', 'event')
         UNION ALL
         SELECT gi.id, gi.kind, gi.title, gi.body, gi.due_at, gi.status,
                gi.creator_name, gi.created_at
         FROM group_items gi WHERE gi.group_id = $2
           AND NOT EXISTS (SELECT 1 FROM items i WHERE i.id = gi.id)
       ) entries ORDER BY created_at DESC LIMIT 100`,
      [group.workspace_user_id, group.id],
    );
  }

  async leaveOwned(
    ownerId: string,
    groupId: string,
  ): Promise<{ status: 'left' | 'suspended' }> {
    const group = await this.ownedGroup(ownerId, groupId);
    if (group.status !== 'left') {
      await this.close(
        group,
        'Satsy keluar dari grup ini atas permintaan pemilik. Item lama tetap ada di dashboard pemilik.',
      );
    }
    const updated = await this.ownedGroup(ownerId, groupId);
    return { status: updated.status === 'left' ? 'left' : 'suspended' };
  }

  /** Keep a channel-only cleanup record when the owner row is about to vanish. */
  async prepareOwnerDeletion(ownerId: string): Promise<void> {
    await this.source.query(
      `INSERT INTO group_cleanup(channel, channel_group_id)
       SELECT channel, channel_group_id FROM groups WHERE owner_user_id = $1 AND status <> 'left'
       ON CONFLICT(channel, channel_group_id) DO NOTHING`,
      [ownerId],
    );
  }

  private async ownedGroup(
    ownerId: string,
    groupId: string,
  ): Promise<GroupRow> {
    const rows = await this.source.query<GroupRow[]>(
      `SELECT * FROM groups WHERE id = $1 AND owner_user_id = $2`,
      [groupId, ownerId],
    );
    if (!rows[0]) throw new NotFoundException('Grup tidak ditemukan.');
    return rows[0];
  }

  async handle(inbound: InboundMessage): Promise<void> {
    if (
      (inbound.channel !== 'telegram' && inbound.channel !== 'whatsapp') ||
      !inbound.chatType ||
      inbound.chatType === 'private'
    )
      return;
    if (
      inbound.channel === 'telegram' &&
      inbound.botMembership === 'promoted'
    ) {
      const group = await this.groupByChat(
        inbound.channel,
        inbound.channelUserId,
      );
      if (group && group.status !== 'left') {
        await this.close(
          group,
          'Satsy keluar karena bot grup harus menjadi anggota biasa.',
        );
      } else {
        await this.telegram.leaveChat(inbound.channelUserId);
      }
      return;
    }
    if (!this.enabled(inbound.channel) && inbound.botMembership === 'joined') {
      await this.leaveChat(inbound.channel, inbound.channelUserId);
      return;
    }
    if (
      !this.enabled(inbound.channel) &&
      !inbound.groupMigration &&
      inbound.botMembership !== 'left'
    )
      return;
    if (inbound.channel === 'telegram' && inbound.groupMigration) {
      await this.source.transaction(async (manager) => {
        await manager.query(
          `DELETE FROM groups WHERE channel = 'telegram' AND channel_group_id = $1 AND status = 'pending'`,
          [inbound.groupMigration!.to],
        );
        await manager.query(
          `UPDATE groups SET channel_group_id = $1 WHERE channel = 'telegram' AND channel_group_id = $2`,
          [inbound.groupMigration!.to, inbound.groupMigration!.from],
        );
        await manager.query(
          `UPDATE channel_links SET channel_user_id = $1
           WHERE channel = 'telegram' AND channel_user_id = $2
             AND user_id IN (SELECT workspace_user_id FROM groups
                             WHERE channel = 'telegram' AND channel_group_id = $1)`,
          [inbound.groupMigration!.to, inbound.groupMigration!.from],
        );
      });
      return;
    }
    if (inbound.botMembership === 'joined') return this.join(inbound);
    if (inbound.botMembership === 'left') {
      await this.source.transaction(async (manager) => {
        const rows = await manager.query<GroupRow[]>(
          `UPDATE groups SET status = 'left', left_at = now() WHERE channel = $1 AND channel_group_id = $2 RETURNING *`,
          [inbound.channel, inbound.channelUserId],
        );
        if (rows[0]) {
          await manager.query(
            `UPDATE group_items SET status = 'cancelled' WHERE group_id = $1 AND kind IN ('reminder', 'event') AND status = 'active'`,
            [rows[0].id],
          );
          await manager.query(
            `UPDATE items SET status = 'cancelled' WHERE user_id = $1
             AND kind IN ('reminder', 'event') AND status = 'active'`,
            [rows[0].workspace_user_id],
          );
          await manager.query(
            `UPDATE channel_links SET is_active = false WHERE user_id = $1`,
            [rows[0].workspace_user_id],
          );
        }
      });
      return;
    }
    const match = ACTIVATE.exec(inbound.text?.trim() ?? '');
    if (match) return this.activate(inbound, match[1].toUpperCase());
    // A private linking token must not enter group history or an AI prompt.
    if (
      /^\/start(?:@\w+)?(?:\s|$)/i.test(inbound.text?.trim() ?? '') ||
      /^SATSY-[2-9A-HJ-NP-Z]{4}$/i.test(inbound.text?.trim() ?? '')
    )
      return;
    if (!inbound.addressedToBot || !inbound.senderId) return;
    const group = await this.groupByChat(inbound.channel, inbound.channelUserId);
    if (!group || group.status !== 'active' || !group.workspace_user_id) return;
    const turn = await this.conversations.accept(group.workspace_user_id, {
      ...inbound,
      text: inbound.text?.replace(/^(?:@\w+|\/satsy)\s*/iu, '').trim(),
      raw: null,
    });
    await this.source.query(
      `INSERT INTO group_turns(group_id, channel_message_id, sender_channel_id,
        sender_name, content)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT(group_id, channel_message_id) DO NOTHING`,
      [
        group.id,
        inbound.channelMessageId,
        inbound.senderId ?? '',
        inbound.senderName ?? null,
        inbound.text ?? '',
      ],
    );
    if (IngestService.needsIngest({
      mediaRefs: inbound.media ?? null,
      content: inbound.text ?? null,
    })) await this.ingestQueue.enqueue(group.workspace_user_id, turn.inboundMessageId);
    await this.conversationQueue.enqueue(turn);
  }

  private async join(inbound: InboundMessage): Promise<void> {
    const expiresAt = new Date(Date.now() + ACTIVATION_MS);
    const created = await this.source.transaction(async (manager) => {
      await manager.query(
        `SELECT pg_advisory_xact_lock(hashtextextended($1, 0))`,
        [`group-join:${inbound.channel}:${inbound.channelUserId}`],
      );
      const rows = await manager.query<GroupRow[]>(
        `SELECT * FROM groups WHERE channel = $1 AND channel_group_id = $2 FOR UPDATE`,
        [inbound.channel, inbound.channelUserId],
      );
      const existing = rows[0];
      if (
        existing?.status === 'active' ||
        (existing?.status === 'pending' &&
          existing.pending_expires_at &&
          existing.pending_expires_at > new Date())
      )
        return false;
      // Keep the old row (and its items) under its original owner. A fresh
      // activation must never give a new owner access to the old items.
      if (existing) {
        await manager.query(
          `UPDATE groups SET channel_group_id = $1, status = 'left', left_at = now() WHERE id = $2`,
          [`archived:${existing.id}`, existing.id],
        );
        if (existing.workspace_user_id) {
          await manager.query(
            `UPDATE channel_links SET channel_user_id = $1, is_active = false
             WHERE user_id = $2 AND channel = $3 AND channel_user_id = $4`,
            [
              `archived:${existing.id}`,
              existing.workspace_user_id,
              inbound.channel,
              inbound.channelUserId,
            ],
          );
        }
      }
      await manager.query(
        `INSERT INTO groups(channel, channel_group_id, status, pending_expires_at)
         VALUES ($1, $2, 'pending', $3)`,
        [inbound.channel, inbound.channelUserId, expiresAt],
      );
      return true;
    });
    if (!created) return;
    await this.say(
      inbound.channel,
      inbound.channelUserId,
      inbound.channel === 'whatsapp'
        ? 'Hai, aku satsy. Di grup WhatsApp, hanya /satsy, mention nomor bot, atau balasan ke pesanku yang diproses. Data yang disimpan di grup terlihat oleh anggota. Admin Max dapat mengaktifkanku dengan /sambunggrup KODE dalam 10 menit.'
        : 'Hai, aku satsy. Aku hanya memproses pesan yang memanggilku atau membalas pesanku. Data yang disimpan di sini terlihat oleh anggota grup. Admin berpaket Max dapat mengaktifkanku dengan /sambunggrup KODE dalam 10 menit.',
      `join:${inbound.channel}:${inbound.channelUserId}:${expiresAt.toISOString()}`,
    );
  }

  private async activate(inbound: InboundMessage, code: string): Promise<void> {
    if (!this.enabled(inbound.channel)) return;
    const senderId = inbound.senderId;
    if (!senderId) return;
    const senderAliases = [senderId];
    if (inbound.channel === 'whatsapp' && senderId.endsWith('@lid')) {
      const mapping = await this.waha
        .phoneNumberForLid(senderId)
        .catch(() => null);
      if (mapping?.pn && /^\d+@c\.us$/.test(mapping.pn))
        senderAliases.push(mapping.pn);
    } else if (inbound.channel === 'whatsapp' && senderId.endsWith('@c.us')) {
      const mapping = await this.waha
        .lidForPhoneNumber(senderId)
        .catch(() => null);
      if (mapping?.lid && /^\d+@lid$/.test(mapping.lid))
        senderAliases.push(mapping.lid);
    }
    const requests = await this.source.query<
      { id: string; owner_user_id: string }[]
    >(
      `SELECT id, owner_user_id FROM group_activation_requests
        WHERE code_hash = $1 AND channel = $2 AND used_at IS NULL AND expires_at > now()`,
      [hash(code), inbound.channel],
    );
    const request = requests[0];
    let link = null;
    for (const alias of senderAliases) {
      link = await this.linking.identify(inbound.channel, alias);
      if (link) break;
    }
    const user = request
      ? await this.source
          .getRepository(User)
          .findOneBy({ id: request.owner_user_id })
      : null;
    if (
      !request ||
      !link?.isActive ||
      link.userId !== request.owner_user_id ||
      !user ||
      planTier(user) !== 'max'
    ) {
      await this.say(
        inbound.channel,
        inbound.channelUserId,
        'Aktivasi grup memerlukan admin dengan paket Max dan kode yang masih berlaku.',
        `activate-reject:${inbound.channelMessageId}`,
      );
      return;
    }
    let isAdmin = false;
    if (inbound.channel === 'telegram') {
      const admins = await this.telegram.getChatAdministrators(
        inbound.channelUserId,
      );
      const bot = await this.telegram.getMe();
      if (admins.some((member) => String(member.user.id) === String(bot.id))) {
        await this.say(
          inbound.channel,
          inbound.channelUserId,
          'Satsy perlu jadi anggota biasa agar mode privasi grup tetap berlaku. Turunkan hak admin bot lalu coba lagi.',
          `activate-bot-admin:${inbound.channelMessageId}`,
        );
        return;
      }
      isAdmin = admins.some(
        (member) =>
          String(member.user.id) === senderId &&
          (member.status === 'administrator' || member.status === 'creator'),
      );
    } else {
      const participants = await this.waha.groupParticipants(
        inbound.channelUserId,
      );
      isAdmin = participants.some(
        (member) =>
          senderAliases.includes(
            member.id.replace(/@s\.whatsapp\.net$/, '@c.us'),
          ) &&
          (member.role === 'admin' || member.role === 'superadmin'),
      );
    }
    if (!isAdmin) {
      await this.say(
        inbound.channel,
        inbound.channelUserId,
        'Hanya admin grup yang bisa mengaktifkan satsy.',
        `activate-admin:${inbound.channelMessageId}`,
      );
      return;
    }
    const chatTitle =
      inbound.channel === 'telegram'
        ? ((
            await this.telegram
              .getChat(inbound.channelUserId)
              .catch((): { title?: string } => ({}))
          ).title?.slice(0, 200) ?? null)
        : ((
            await this.waha
              .group(inbound.channelUserId)
              .catch((): { subject?: string } => ({}))
          ).subject?.slice(0, 200) ?? null);
    const result = await this.source.transaction(async (manager) => {
      await manager.query(`SELECT id FROM users WHERE id = $1 FOR UPDATE`, [
        user.id,
      ]);
      const pending = await manager.query<GroupRow[]>(
        `SELECT * FROM groups WHERE channel = $1 AND channel_group_id = $2 FOR UPDATE`,
        [inbound.channel, inbound.channelUserId],
      );
      const group = pending[0];
      if (
        !group ||
        group.status !== 'pending' ||
        !group.pending_expires_at ||
        group.pending_expires_at <= new Date()
      )
        return false;
      const existing = await manager.query<{ count: string }[]>(
        `SELECT count(*)::text AS count FROM groups WHERE owner_user_id = $1 AND status = 'active'`,
        [user.id],
      );
      if (Number(existing[0]?.count ?? 0) >= GROUP_LIMIT) return false;
      const spent = await manager.query(
        `UPDATE group_activation_requests SET used_at = now() WHERE id = $1 AND used_at IS NULL AND expires_at > now() RETURNING id`,
        [request.id],
      );
      if (!spent.length) return false;
      const workspace = await manager.query<{ id: string }[]>(
        `INSERT INTO users(google_sub, email, display_name, timezone, locale,
                           plan, primary_channel, account_kind)
         VALUES ($1, $2, $3, $4, $5, 'max', $6, 'group') RETURNING id`,
        [
          `group:${group.id}`,
          `group-${group.id}@internal.invalid`,
          chatTitle ?? 'Grup Satsy',
          user.timezone,
          user.locale,
          group.channel,
        ],
      );
      const workspaceId = workspace[0].id;
      const preference = await manager.query<{ persona: string }[]>(
        `SELECT persona FROM user_preferences WHERE user_id = $1`,
        [user.id],
      );
      await manager.query(
        `INSERT INTO user_preferences(user_id, persona) VALUES ($1, $2)`,
        [workspaceId, preference[0]?.persona ?? 'ramah'],
      );
      await manager.query(
        `INSERT INTO channel_links(user_id, channel, channel_user_id, verified_at, is_active)
         VALUES ($1, $2, $3, now(), true)`,
        [workspaceId, group.channel, group.channel_group_id],
      );
      await manager.query(
        `UPDATE groups SET owner_user_id = $1, title = $2, status = 'active',
         workspace_user_id = $3, activated_at = now(), pending_expires_at = NULL WHERE id = $4`,
        [user.id, chatTitle, workspaceId, group.id],
      );
      return true;
    });
    await this.say(
      inbound.channel,
      inbound.channelUserId,
      result
        ? inbound.channel === 'whatsapp'
          ? 'Satsy aktif di grup ini. Gunakan /satsy, mention nomor bot, atau balas pesanku. Data grup ini terpisah dari data pribadi.'
          : 'Satsy aktif di grup ini. Panggil aku dengan @satsy atau balas pesanku. Aku hanya memakai data grup ini; data pribadi siapa pun tidak kubuka di sini.'
        : 'Grup belum bisa diaktifkan. Periksa kode, batas grup, dan waktu aktivasi.',
      `activate:${inbound.channelMessageId}`,
    );
  }

  async process(inbound: InboundMessage): Promise<void> {
    if (!this.enabled(inbound.channel)) return;
    const group = await this.groupByChat(
      inbound.channel,
      inbound.channelUserId,
    );
    if (!group || group.status !== 'active' || !group.owner_user_id) return;
    const owner = await this.source
      .getRepository(User)
      .findOneBy({ id: group.owner_user_id });
    if (!owner || planTier(owner) !== 'max') {
      await this.close(
        group,
        'Fitur grup ini sudah tidak aktif. Item lama tetap ada di dashboard pemilik.',
      );
      return;
    }
    if (inbound.media?.length) {
      await this.say(
        group.channel,
        group.channel_group_id,
        'Di grup aku baru menerima pesan teks.',
        `media:${inbound.channelMessageId}`,
      );
      return;
    }
    const previous = await this.source.query<{ reply: string | null }[]>(
      `SELECT reply FROM group_turns WHERE group_id = $1 AND channel_message_id = $2`,
      [group.id, inbound.channelMessageId],
    );
    if (previous[0]?.reply) {
      await this.say(
        group.channel,
        group.channel_group_id,
        previous[0].reply,
        `turn:${group.id}:${inbound.channelMessageId}`,
      );
      return;
    }
    const rawText = inbound.text?.trim() ?? '';
    if (!rawText) return;
    const text = rawText.replace(/^(?:@\w+|\/satsy)\s*/iu, '').trim();
    if (!text || text.length > 2000) {
      await this.say(
        group.channel,
        group.channel_group_id,
        'Tulis permintaan teks sampai 2.000 karakter ya.',
        `length:${inbound.channelMessageId}`,
      );
      return;
    }
    const period = energyCycle(owner).period;
    const day = localDay(new Date(), owner.timezone);
    const [usage, memberUsage, energy] = await Promise.all([
      this.source.query<{ spent: number }[]>(
        `SELECT spent FROM group_usage WHERE owner_user_id = $1 AND period = $2`,
        [owner.id, period],
      ),
      this.source.query<{ spent: number }[]>(
        `SELECT spent FROM group_member_usage WHERE group_id = $1 AND sender_channel_id = $2 AND day = $3`,
        [group.id, inbound.senderId, day],
      ),
      this.energy.summary(owner),
    ]);
    if (
      (usage[0]?.spent ?? 0) >= GROUP_TURNS_PER_CYCLE ||
      (memberUsage[0]?.spent ?? 0) >= MEMBER_TURNS_PER_DAY ||
      energy.remaining <= 0
    ) {
      await this.say(
        group.channel,
        group.channel_group_id,
        'Jatah penggunaan grup saat ini habis. Coba lagi setelah jatahnya terisi.',
        `quota:${inbound.channelMessageId}`,
      );
      return;
    }
    const items = await this.source.query<GroupItem[]>(
      `SELECT id, kind, title, body, due_at, status FROM group_items
        WHERE group_id = $1 AND status = 'active' ORDER BY created_at DESC LIMIT 50`,
      [group.id],
    );
    let action: GroupAction;
    try {
      action = await this.chooseAction(owner, group, text, items);
    } catch (error) {
      this.logger.error(`Group AI failed in ${group.id}`, error);
      await this.say(
        group.channel,
        group.channel_group_id,
        'Lagi ada gangguan, coba lagi sebentar ya.',
        `error:${inbound.channelMessageId}`,
      );
      return;
    }
    const reply = await inTransaction(this.source, async (manager) => {
      // The owner lock serializes all groups on this subscription, including
      // concurrent energy spends in private chat.
      const [lockedOwner] = await manager.query<{ id: string }[]>(
        `SELECT id FROM users WHERE id = $1 FOR UPDATE`,
        [owner.id],
      );
      if (!lockedOwner) return null;
      const currentOwner = await manager
        .getRepository(User)
        .findOneBy({ id: owner.id });
      if (!currentOwner || planTier(currentOwner) !== 'max') return null;
      const currentGroup = await manager.query<GroupRow[]>(
        `SELECT * FROM groups WHERE id = $1 FOR UPDATE`,
        [group.id],
      );
      if (currentGroup[0]?.status !== 'active') return null;
      const already = await manager.query<{ reply: string | null }[]>(
        `SELECT reply FROM group_turns WHERE group_id = $1 AND channel_message_id = $2`,
        [group.id, inbound.channelMessageId],
      );
      if (already.length) return already[0].reply;
      const [currentUsage] = await manager.query<{ spent: number }[]>(
        `SELECT spent FROM group_usage WHERE owner_user_id = $1 AND period = $2`,
        [owner.id, period],
      );
      const [currentMember] = await manager.query<{ spent: number }[]>(
        `SELECT spent FROM group_member_usage WHERE group_id = $1 AND sender_channel_id = $2 AND day = $3`,
        [group.id, inbound.senderId, day],
      );
      if (
        (currentUsage?.spent ?? 0) >= GROUP_TURNS_PER_CYCLE ||
        (currentMember?.spent ?? 0) >= MEMBER_TURNS_PER_DAY
      ) {
        return 'Jatah penggunaan grup saat ini habis. Coba lagi setelah jatahnya terisi.';
      }
      const spent = await this.energy.spend(currentOwner);
      if (!spent.allowed)
        return 'Jatah penggunaan grup saat ini habis. Coba lagi setelah jatahnya terisi.';
      const answer = await this.applyAction(
        manager,
        group.id,
        inbound,
        action,
        items,
        owner.timezone,
      );
      await manager.query(
        `INSERT INTO group_usage(owner_user_id, period, spent) VALUES ($1, $2, 1)
         ON CONFLICT(owner_user_id, period) DO UPDATE SET spent = group_usage.spent + 1`,
        [owner.id, period],
      );
      await manager.query(
        `INSERT INTO group_member_usage(group_id, sender_channel_id, day, spent) VALUES ($1, $2, $3, 1)
         ON CONFLICT(group_id, sender_channel_id, day) DO UPDATE SET spent = group_member_usage.spent + 1`,
        [group.id, inbound.senderId, day],
      );
      await manager.query(
        `INSERT INTO group_turns(group_id, channel_message_id, sender_channel_id, sender_name, content, reply, completed_at)
         VALUES ($1, $2, $3, $4, $5, $6, now())`,
        [
          group.id,
          inbound.channelMessageId,
          inbound.senderId,
          inbound.senderName ?? null,
          text,
          answer,
        ],
      );
      return answer;
    });
    const reminder = await this.source.query<{ id: string; due_at: Date }[]>(
      `SELECT id, due_at FROM group_items WHERE group_id = $1 AND source_message_id = $2 AND due_at IS NOT NULL AND status = 'active'`,
      [group.id, inbound.channelMessageId],
    );
    if (reminder[0]) {
      try {
        await this.jobs.add(
          'group.reminder',
          { itemId: reminder[0].id },
          {
            jobId: `group-reminder-${reminder[0].id}`,
            delay: Math.max(0, reminder[0].due_at.getTime() - Date.now()),
            attempts: 10,
            removeOnComplete: true,
          },
        );
      } catch (error) {
        // The gateway sweep reconstructs missed group reminders from the row.
        this.logger.warn(
          `Could not schedule group reminder ${reminder[0].id}: ${String(error)}`,
        );
      }
    }
    if (reply)
      await this.say(
        group.channel,
        group.channel_group_id,
        reply,
        `turn:${group.id}:${inbound.channelMessageId}`,
      );
  }

  private async chooseAction(
    owner: User,
    group: GroupRow,
    text: string,
    items: GroupItem[],
  ): Promise<GroupAction> {
    const itemList = items.map((item) => ({
      id: item.id,
      kind: item.kind,
      title: item.title,
      due_at: item.due_at?.toISOString() ?? null,
    }));
    const previous = await this.source.query<
      { content: string; reply: string | null }[]
    >(
      `SELECT content, reply FROM group_turns WHERE group_id = $1 AND completed_at IS NOT NULL
       ORDER BY created_at DESC LIMIT 6`,
      [group.id],
    );
    const response = await this.model.create({
      model: this.ai.complexModel,
      maxOutputTokens: Math.min(this.ai.maxOutputTokens, 1200),
      reasoningEffort: this.ai.simpleTurnEffort,
      promptCacheKey: `group:${group.id}`,
      parallelToolCalls: false,
      toolChoice: 'required',
      tools: [ACTION_TOOL],
      input: [
        {
          role: 'developer',
          content: [
            `You are Satsy in a ${group.channel} group. Only group items below are available. Never imply access to private messages, files, memory, calendar, subscriptions, or other groups.`,
            'Choose one group_action. Create tasks, reminders and events when asked. Reminders/events require an explicit or inferable future time. Ask for missing time using action=reply. Keep replies concise in Indonesian.',
            `Current time: ${new Date().toISOString()}. Owner timezone: ${owner.timezone}.`,
            `Active items in this group only: ${JSON.stringify(itemList)}.`,
          ].join('\n'),
        },
        ...previous
          .reverse()
          .flatMap((turn) => [
            { role: 'user' as const, content: turn.content },
            ...(turn.reply
              ? [{ role: 'assistant' as const, content: turn.reply }]
              : []),
          ]),
        { role: 'user', content: text },
      ],
      timeoutMs: 30_000,
    });
    if (
      response.refusal ||
      response.toolCalls.length !== 1 ||
      response.toolCalls[0].name !== 'group_action'
    ) {
      throw new Error('Group model returned no single action');
    }
    const parsed = JSON.parse(response.toolCalls[0].arguments) as GroupAction;
    if (!['create', 'list', 'done', 'reply'].includes(parsed.action))
      throw new Error('Invalid group action');
    return parsed;
  }

  private async applyAction(
    manager: import('typeorm').EntityManager,
    groupId: string,
    inbound: InboundMessage,
    action: GroupAction,
    items: GroupItem[],
    timezone: string,
  ): Promise<string> {
    if (action.action === 'list') {
      if (!items.length) return 'Belum ada item aktif di grup ini.';
      return `*📋 Agenda grup*\n\n${items
        .slice(0, 15)
        .map(
          (item, index) =>
            `${index + 1}. ${item.title}${item.due_at ? `\n🗓️ Waktu: ${localDateTime(item.due_at, timezone)}` : ''}`,
        )
        .join('\n\n')}`;
    }
    if (action.action === 'done') {
      if (
        !action.target_id ||
        !items.some((item) => item.id === action.target_id)
      )
        return 'Item itu tidak ditemukan di grup ini.';
      const changed = await manager.query(
        `UPDATE group_items SET status = 'done' WHERE id = $1 AND group_id = $2 AND status = 'active' RETURNING id`,
        [action.target_id, groupId],
      );
      const title = items.find((item) => item.id === action.target_id)?.title;
      return changed.length
        ? `*✅ Item grup selesai*\n\n${title ?? 'Item grup'}`
        : 'Item itu sudah tidak aktif.';
    }
    if (action.action === 'create') {
      const kind = action.kind;
      const title = action.title?.trim();
      if (
        !kind ||
        !['reminder', 'task', 'event'].includes(kind) ||
        !title ||
        title.length > 200
      )
        return 'Sebutkan kegiatan yang ingin disimpan ya.';
      if (action.due_at && !/(Z|[+-]\d{2}:\d{2})$/i.test(action.due_at)) {
        return 'Sebutkan tanggal dan jam dengan zona waktu yang jelas ya.';
      }
      const dueAt = action.due_at ? new Date(action.due_at) : null;
      if (dueAt && !Number.isFinite(dueAt.getTime()))
        return 'Waktunya belum jelas. Sebutkan tanggal dan jamnya ya.';
      if (
        (kind === 'reminder' || kind === 'event') &&
        (!dueAt || !Number.isFinite(dueAt.getTime()) || dueAt <= new Date())
      ) {
        return 'Kapan waktunya? Sebutkan tanggal dan jamnya ya.';
      }
      await manager.query(
        `INSERT INTO group_items(group_id, kind, title, body, due_at, creator_channel_id, creator_name, source_message_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) ON CONFLICT(group_id, source_message_id) DO NOTHING`,
        [
          groupId,
          kind,
          title,
          action.body?.slice(0, 2000) ?? null,
          dueAt,
          inbound.senderId,
          inbound.senderName ?? null,
          inbound.channelMessageId,
        ],
      );
      const kindLabel = { reminder: 'Pengingat', task: 'Tugas', event: 'Acara' }[kind];
      const icon = kind === 'reminder' ? '⏰' : kind === 'event' ? '📅' : '📌';
      return [`*${icon} ${kindLabel} grup tersimpan*`, '', title,
        dueAt ? `🗓️ Waktu: ${localDateTime(dueAt, timezone)}` : undefined]
        .filter((line) => line !== undefined).join('\n');
    }
    return (
      action.reply?.trim().slice(0, 2000) ||
      'Aku belum paham. Coba tulis ulang ya.'
    );
  }

  private enabled(channel: string): boolean {
    return channel === 'telegram'
      ? this.groupPrivacyConfirmed
      : channel === 'whatsapp' && this.whatsappGroupsEnabled;
  }

  private async leaveChat(channel: string, chatId: string): Promise<void> {
    if (channel === 'telegram') await this.telegram.leaveChat(chatId);
    else await this.waha.leaveGroup(chatId);
  }

  private async groupByChat(
    channel: string,
    chatId: string,
  ): Promise<GroupRow | null> {
    const rows = await this.source.query<GroupRow[]>(
      `SELECT * FROM groups WHERE channel = $1 AND channel_group_id = $2`,
      [channel, chatId],
    );
    return rows[0] ?? null;
  }

  private async say(
    channel: string,
    chatId: string,
    text: string,
    key: string,
  ): Promise<void> {
    const scopedKey = `${channel}:${chatId}:${key}`;
    await this.source.transaction(async (manager) => {
      await manager.query(
        `SELECT pg_advisory_xact_lock(hashtextextended($1, 0))`,
        [scopedKey],
      );
      const previous = await manager.query<{ idempotency_key: string }[]>(
        `SELECT idempotency_key FROM group_outbound WHERE idempotency_key = $1`,
        [scopedKey],
      );
      if (previous.length) return;
      let sentId: string;
      if (channel === 'telegram') {
        const sent = await this.telegram.sendMessage({
          chat_id: chatId,
          text,
          link_preview_options: { is_disabled: true },
        });
        sentId = String(sent.message_id);
      } else {
        const sent = await this.wahaAdapter.send(chatId, {
          text,
          idempotencyKey: scopedKey,
        });
        sentId = sent.channelMessageId;
      }
      await manager.query(
        `INSERT INTO group_outbound(idempotency_key, channel_message_id) VALUES ($1, $2)`,
        [scopedKey, sentId],
      );
    });
  }

  /** Called by the gateway process; API instances never poll or send proactively. */
  async sweep(now = new Date()): Promise<void> {
    const cleanup = await this.source.query<
      { channel: string; channel_group_id: string }[]
    >(
      `SELECT channel, channel_group_id FROM group_cleanup ORDER BY created_at LIMIT 100`,
    );
    for (const row of cleanup) {
      try {
        await this.say(
          row.channel,
          row.channel_group_id,
          'Satsy keluar karena akun pemilik grup dihapus.',
          `account-delete:${row.channel}:${row.channel_group_id}`,
        );
        await this.leaveChat(row.channel, row.channel_group_id);
        await this.source.query(
          `DELETE FROM group_cleanup WHERE channel = $1 AND channel_group_id = $2`,
          [row.channel, row.channel_group_id],
        );
      } catch (error) {
        this.logger.warn(
          `Could not finish account-deletion group cleanup: ${String(error)}`,
        );
      }
    }
    const pending = await this.source.query<GroupRow[]>(
      `SELECT * FROM groups WHERE status = 'pending' AND pending_expires_at <= $1 LIMIT 100`,
      [now],
    );
    for (const group of pending)
      await this.close(
        group,
        'Waktu aktivasi grup habis. Admin Max dapat menambahkan satsy lagi saat siap.',
      );

    const suspended = await this.source.query<GroupRow[]>(
      `SELECT * FROM groups WHERE status = 'suspended' LIMIT 100`,
    );
    for (const group of suspended)
      await this.close(
        group,
        'Fitur grup ini sudah tidak aktif. Item lama tetap ada di dashboard pemilik.',
      );

    const active = await this.source.query<GroupRow[]>(
      `SELECT * FROM groups WHERE status = 'active'`,
    );
    for (const group of active) {
      if (!this.enabled(group.channel)) {
        await this.close(
          group,
          'Fitur grup ini belum aktif. Satsy keluar dari grup.',
        );
        continue;
      }
      const owner = group.owner_user_id
        ? await this.source
            .getRepository(User)
            .findOneBy({ id: group.owner_user_id })
        : null;
      if (!owner || planTier(owner, now) !== 'max') {
        await this.close(
          group,
          'Fitur grup ini sudah tidak aktif. Item lama tetap ada di dashboard pemilik.',
        );
      }
    }

    const due = await this.source.query<
      (GroupItem & {
        group_id: string;
        channel_group_id: string;
        owner_user_id: string;
      })[]
    >(
      `SELECT i.*, g.channel_group_id, g.owner_user_id FROM group_items i
       JOIN groups g ON g.id = i.group_id
       WHERE g.status = 'active' AND i.status = 'active' AND i.notified_at IS NULL
         AND i.due_at IS NOT NULL AND i.due_at <= $1
       ORDER BY i.due_at ASC LIMIT 100`,
      [now],
    );
    for (const item of due)
      await this.deliverReminder(item.id, now).catch((error) => {
        this.logger.warn(
          `Could not deliver group reminder ${item.id}: ${String(error)}`,
        );
      });
  }

  async deliverReminder(itemId: string, now = new Date()): Promise<void> {
    await this.source.transaction(async (manager) => {
      const locked = await manager.query<(GroupItem & { group_id: string })[]>(
        `SELECT * FROM group_items WHERE id = $1 AND status = 'active' AND notified_at IS NULL AND due_at <= $2 FOR UPDATE`,
        [itemId, now],
      );
      const item = locked[0];
      if (!item) return;
      const group = await manager.query<GroupRow[]>(
        `SELECT * FROM groups WHERE id = $1`,
        [item.group_id],
      );
      if (group[0]?.status !== 'active' || !group[0].owner_user_id) return;
      if (!this.enabled(group[0].channel)) return;
      const owner = await manager
        .getRepository(User)
        .findOneBy({ id: group[0].owner_user_id });
      if (!owner || planTier(owner, now) !== 'max') return;
      await this.say(
        group[0].channel,
        group[0].channel_group_id,
        `Pengingat grup: ${item.title}`,
        `group-due:${item.id}`,
      );
      await manager.query(
        `UPDATE group_items SET notified_at = now() WHERE id = $1`,
        [item.id],
      );
    });
  }

  private async close(group: GroupRow, text: string): Promise<void> {
    await this.source.transaction(async (manager) => {
      await manager.query(
        `UPDATE groups SET status = 'suspended' WHERE id = $1 AND status <> 'left'`,
        [group.id],
      );
      await manager.query(
        `UPDATE group_items SET status = 'cancelled' WHERE group_id = $1 AND kind IN ('reminder', 'event') AND status = 'active'`,
        [group.id],
      );
      if (group.workspace_user_id) {
        await manager.query(
          `UPDATE items SET status = 'cancelled' WHERE user_id = $1
           AND kind IN ('reminder', 'event') AND status = 'active'`,
          [group.workspace_user_id],
        );
        await manager.query(
          `UPDATE channel_links SET is_active = false WHERE user_id = $1`,
          [group.workspace_user_id],
        );
      }
    });
    try {
      await this.say(
        group.channel,
        group.channel_group_id,
        text,
        `leave:${group.id}`,
      );
      await this.leaveChat(group.channel, group.channel_group_id);
      await this.source.query(
        `UPDATE groups SET status = 'left', left_at = now() WHERE id = $1`,
        [group.id],
      );
    } catch (error) {
      this.logger.warn(
        `Could not leave Telegram group ${group.id}: ${String(error)}`,
      );
    }
  }
}

function hash(code: string): string {
  return createHash('sha256').update(code).digest('hex');
}

function localDay(date: Date, timezone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function localDateTime(date: Date, timezone: string): string {
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: timezone,
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}
