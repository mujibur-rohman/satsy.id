import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource, In } from 'typeorm';
import type { SessionConfig } from '../../config/configuration.js';
import { apiErrors } from '../../common/copy/api-errors.copy.js';
import {
  AgentTurn,
  Attachment,
  AuditLog,
  ChannelLink,
  ChannelLinkCode,
  Folder,
  FinancialTransaction,
  FinancialBudget,
  FinancialBudgetNotification,
  Item,
  Memory,
  Message,
  Payment,
  Subscription,
  EnergyUsage,
  User,
  UserPreference,
} from '../../database/entities/index.js';
import { ObjectStorage } from '../attachments/object-storage.js';
import { AuditLogService } from '../audit/audit-log.service.js';
import { mailMessage, type MailMessage } from '../mail/mail-job.js';
import { MailQueue } from '../mail/mail-queue.service.js';
import {
  accountDeletedEmail,
  dataExportedEmail,
} from '../mail/templates/satsy-emails.js';
import { ReminderSchedulerService } from '../reminders/reminder-scheduler.service.js';
import type { ExportFormat } from './dto/data-privacy.dto.js';

export interface DataExportFile {
  body: Buffer;
  contentType: string;
  filename: string;
}

@Injectable()
export class DataPrivacyService {
  private readonly logger = new Logger(DataPrivacyService.name);
  private readonly webAppUrl: string;

  constructor(
    private readonly source: DataSource,
    private readonly storage: ObjectStorage,
    private readonly reminders: ReminderSchedulerService,
    private readonly audit: AuditLogService,
    private readonly mail: MailQueue,
    config: ConfigService,
  ) {
    this.webAppUrl = config.getOrThrow<SessionConfig>('session').webAppUrl;
  }

  async export(user: User, format: ExportFormat): Promise<DataExportFile> {
    const data = await this.collect(user);
    const stamp = new Date().toISOString().slice(0, 10);
    const file =
      format === 'csv'
        ? {
            body: Buffer.from(itemsCsv(data.items, data.groupItems), 'utf8'),
            contentType: 'text/csv; charset=utf-8',
            filename: `satsy-items-${stamp}.csv`,
          }
        : {
            body: Buffer.from(JSON.stringify(data, null, 2), 'utf8'),
            contentType: 'application/json; charset=utf-8',
            filename: `satsy-data-${stamp}.json`,
          };

    await this.audit.record({
      userId: user.id,
      actor: 'user',
      action: 'data_export',
      target: format,
      metadata: {
        itemCount: data.items.length,
        groupItemCount: data.groupItems.length,
        memoryCount: data.memories.length,
        attachmentCount: data.attachments.length,
        folderCount: data.folders.length,
      },
    });

    // UU PDP (06 §4): the email is the record that access was given, and the
    // one place someone learns their data left the account if it was not them.
    const exportedAt = new Date();
    await this.sendQuietly(
      mailMessage(
        user.email,
        dataExportedEmail({
          name: user.displayName?.trim() || 'kamu',
          timeZone: user.timezone,
          format,
          exportedAt,
          privacyUrl: new URL('/data-privasi', this.webAppUrl).toString(),
        }),
        'data-exported',
      ),
      `data-exported:${user.id}:${exportedAt.getTime()}`,
    );

    return file;
  }

  async deleteAccount(user: User, confirmation: string): Promise<void> {
    const expected = user.locale === 'en-US' ? 'DELETE ACCOUNT' : 'HAPUS AKUN';
    if (confirmation !== expected) {
      throw new BadRequestException(
        apiErrors(user.locale).accountDeleteConfirmation,
      );
    }

    await this.source.query(
      `INSERT INTO group_cleanup(channel, channel_group_id)
       SELECT channel, channel_group_id FROM groups
       WHERE owner_user_id = $1 AND status <> 'left'
       ON CONFLICT(channel, channel_group_id) DO NOTHING`,
      [user.id],
    );

    const workspaces = await this.source.query<{ workspace_user_id: string }[]>(
      `SELECT workspace_user_id FROM groups
       WHERE owner_user_id = $1 AND workspace_user_id IS NOT NULL`,
      [user.id],
    );
    const ownedUserIds = [user.id, ...workspaces.map((row) => row.workspace_user_id)];
    const attachments = await this.source.getRepository(Attachment).find({
      where: { userId: In(ownedUserIds) },
      withDeleted: true,
      select: { storageKey: true },
    });
    const objectKeys = [
      ...new Set(
        attachments
          .map((attachment) => attachment.storageKey)
          .filter((key): key is string => Boolean(key)),
      ),
    ];

    for (const key of objectKeys) await this.storage.remove(key);

    const reminderIds = await this.source.getRepository(Item).find({
      where: { userId: In(ownedUserIds), kind: 'reminder' },
      withDeleted: true,
      select: { id: true },
    });

    await this.source.transaction(async (manager) => {
      // Dependants go first so their contents are removed explicitly. The
      // final hard delete also cascades to newer user-owned tables (for
      // example calendar connections) that may not need custom cleanup here.
      await manager.delete(AgentTurn, { userId: user.id });
      await manager.delete(Memory, { userId: user.id });
      await manager.delete(Attachment, { userId: user.id });
      // After the attachments that point at them, so the SET NULL on
      // `folder_id` never has to fire.
      await manager.delete(Folder, { userId: user.id });
      await manager.delete(Item, { userId: user.id });
      await manager.delete(Message, { userId: user.id });
      await manager.delete(Payment, { userId: user.id });
      await manager.delete(Subscription, { userId: user.id });
      await manager.delete(EnergyUsage, { userId: user.id });
      await manager.delete(ChannelLinkCode, { userId: user.id });
      await manager.delete(ChannelLink, { userId: user.id });
      await manager.delete(UserPreference, { userId: user.id });
      await manager.delete(AuditLog, { userId: user.id });
      await manager.delete(User, { id: user.id });
    });

    await Promise.all(
      reminderIds.map((reminder) => this.reminders.cancel(reminder.id)),
    );
    await this.audit.record({
      // Keep proof that a deletion happened without retaining a link back to
      // the deleted account or its Google identity.
      userId: null,
      actor: 'user',
      action: 'data_delete',
      target: 'account',
      metadata: {
        attachmentObjectsDeleted: objectKeys.length,
        remindersCancelled: reminderIds.length,
      },
    });

    // The address is read from the row just deleted; nothing is kept to send it.
    const deletedAt = new Date();
    await this.sendQuietly(
      mailMessage(
        user.email,
        accountDeletedEmail({
          name: user.displayName?.trim() || 'kamu',
          timeZone: user.timezone,
          deletedAt,
          homeUrl: new URL('/', this.webAppUrl).toString(),
        }),
        'account-deleted',
      ),
      `account-deleted:${user.id}`,
    );
  }

  /** The data already left or is already gone; a queue hiccup must not undo that response. */
  private async sendQuietly(message: MailMessage, key: string): Promise<void> {
    try {
      await this.mail.enqueue(message, key);
    } catch (error) {
      this.logger.error(
        `Mail ${key} was not queued`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  private async collect(user: User) {
    const groupWorkspaces = await this.source.query<{
      id: string;
      workspaceUserId: string;
    }[]>(
      `SELECT id, workspace_user_id AS "workspaceUserId" FROM groups
       WHERE owner_user_id = $1 AND workspace_user_id IS NOT NULL`,
      [user.id],
    );
    const workspaceIds = groupWorkspaces.map((group) => group.workspaceUserId);
    const [
      preference,
      channels,
      items,
      memories,
      messages,
      attachments,
      folders,
      subscription,
      payments,
      energy,
      financialTransactions,
      financialBudgets,
      financialBudgetNotifications,
      groups,
    ] = await Promise.all([
      this.source.getRepository(UserPreference).findOneBy({ userId: user.id }),
      this.source
        .getRepository(ChannelLink)
        .find({ where: { userId: user.id } }),
      this.source.getRepository(Item).find({
        where: { userId: user.id },
        withDeleted: true,
        order: { createdAt: 'ASC' },
      }),
      this.source.getRepository(Memory).find({
        where: { userId: user.id },
        withDeleted: true,
        order: { createdAt: 'ASC' },
      }),
      this.source.getRepository(Message).find({
        where: { userId: user.id },
        order: { createdAt: 'ASC' },
      }),
      this.source.getRepository(Attachment).find({
        where: { userId: user.id },
        withDeleted: true,
        order: { createdAt: 'ASC' },
      }),
      this.source.getRepository(Folder).find({
        where: { userId: user.id },
        withDeleted: true,
        order: { createdAt: 'ASC' },
      }),
      this.source.getRepository(Subscription).findOneBy({ userId: user.id }),
      this.source.getRepository(Payment).find({
        where: { userId: user.id },
        order: { createdAt: 'ASC' },
      }),
      this.source.getRepository(EnergyUsage).find({
        where: { userId: user.id },
        order: { period: 'ASC' },
      }),
      this.source.getRepository(FinancialTransaction).find({ where: { userId: user.id }, withDeleted: true, order: { createdAt: 'ASC' } }),
      this.source.getRepository(FinancialBudget).find({ where: { userId: user.id }, withDeleted: true, order: { createdAt: 'ASC' } }),
      this.source.getRepository(FinancialBudgetNotification).find({ where: { userId: user.id } }),
      this.source.query(
        `SELECT id, channel, title, status, joined_at AS "joinedAt", activated_at AS "activatedAt", left_at AS "leftAt"
         FROM groups WHERE owner_user_id = $1 ORDER BY joined_at ASC`, [user.id],
      ),
    ]);

    const [workspaceItems, workspaceMemories, workspaceMessages,
      workspaceAttachments, workspaceFolders, workspaceTransactions,
      workspaceBudgets] = await Promise.all([
      this.source.getRepository(Item).find({ where: { userId: In(workspaceIds) }, withDeleted: true }),
      this.source.getRepository(Memory).find({ where: { userId: In(workspaceIds) }, withDeleted: true }),
      this.source.getRepository(Message).find({ where: { userId: In(workspaceIds) } }),
      this.source.getRepository(Attachment).find({ where: { userId: In(workspaceIds) }, withDeleted: true }),
      this.source.getRepository(Folder).find({ where: { userId: In(workspaceIds) }, withDeleted: true }),
      this.source.getRepository(FinancialTransaction).find({ where: { userId: In(workspaceIds) }, withDeleted: true }),
      this.source.getRepository(FinancialBudget).find({ where: { userId: In(workspaceIds) }, withDeleted: true }),
    ]);
    const workspaceGroupId = new Map(groupWorkspaces.map((group) => [group.workspaceUserId, group.id]));
    const currentGroupItems = workspaceItems.map((item) => ({
      ...item,
      groupId: workspaceGroupId.get(item.userId),
      creatorName: null,
    }));

    return {
      exportedAt: new Date().toISOString(),
      account: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        timezone: user.timezone,
        locale: user.locale,
        plan: user.plan,
        planExpiresAt: user.planExpiresAt,
        createdAt: user.createdAt,
      },
      preference,
      channels: channels.map(({ channelUserId, ...channel }) => ({
        ...channel,
        identity: channelUserId,
      })),
      items,
      groups,
      groupItems: currentGroupItems,
      groupData: groupWorkspaces.map((group) => ({
        groupId: group.id,
        memories: workspaceMemories.filter((row) => row.userId === group.workspaceUserId)
          .map(({ embedding: _embedding, ...memory }) => memory),
        messages: workspaceMessages.filter((row) => row.userId === group.workspaceUserId),
        attachments: workspaceAttachments.filter((row) => row.userId === group.workspaceUserId)
          .map(({ storageKey: _storageKey, shareToken: _shareToken, ...file }) => file),
        folders: workspaceFolders.filter((row) => row.userId === group.workspaceUserId),
        financialTransactions: workspaceTransactions.filter((row) => row.userId === group.workspaceUserId),
        financialBudgets: workspaceBudgets.filter((row) => row.userId === group.workspaceUserId),
      })),
      memories: memories.map(({ embedding: _embedding, ...memory }) => memory),
      messages,
      // The object key and the share token are infrastructure secrets, not
      // the user's data: one names a private bucket path, the other *is* the
      // permission on a link, and an export is a file that gets emailed on.
      attachments: attachments.map(
        ({ storageKey: _storageKey, shareToken: _shareToken, ...file }) => file,
      ),
      folders,
      subscription,
      payments,
      energy,
      financialTransactions,
      financialBudgets,
      financialBudgetNotifications,
    };
  }
}

const ITEM_CSV_COLUMNS = [
  'id',
  'groupId',
  'kind',
  'status',
  'title',
  'body',
  'dueAt',
  'endsAt',
  'allDay',
  'priority',
  'tags',
  'createdAt',
  'updatedAt',
  'deletedAt',
  'creatorName',
] as const;

export function itemsCsv(items: Item[], groupItems: Record<string, unknown>[] = []): string {
  const records: Record<string, unknown>[] = [
    ...items.map((item) => ({ ...item, groupId: null, creatorName: null })),
    ...groupItems,
  ];
  const rows = records.map((item) =>
    ITEM_CSV_COLUMNS.map((column) => {
      const value = item[column];
      return csvCell(Array.isArray(value) ? value.join(',') : value);
    }).join(','),
  );

  return `\uFEFF${ITEM_CSV_COLUMNS.join(',')}\n${rows.join('\n')}\n`;
}

function csvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const text = value instanceof Date ? value.toISOString() : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}
