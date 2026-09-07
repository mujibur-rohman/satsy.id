import { BadRequestException, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { apiErrors } from '../../common/copy/api-errors.copy.js';
import {
  AgentTurn,
  Attachment,
  ChannelLink,
  ChannelLinkCode,
  Item,
  Memory,
  Message,
  Payment,
  Subscription,
  UsageCounter,
  User,
  UserPreference,
} from '../../database/entities/index.js';
import { ObjectStorage } from '../attachments/object-storage.js';
import { AuditLogService } from '../audit/audit-log.service.js';
import { ReminderSchedulerService } from '../reminders/reminder-scheduler.service.js';
import { VaultService } from '../vault/vault.service.js';
import type { ExportFormat } from './dto/data-privacy.dto.js';

export interface DataExportFile {
  body: Buffer;
  contentType: string;
  filename: string;
}

@Injectable()
export class DataPrivacyService {
  constructor(
    private readonly source: DataSource,
    private readonly storage: ObjectStorage,
    private readonly reminders: ReminderSchedulerService,
    private readonly vault: VaultService,
    private readonly audit: AuditLogService,
  ) {}

  async export(user: User, format: ExportFormat): Promise<DataExportFile> {
    const data = await this.collect(user);
    const stamp = new Date().toISOString().slice(0, 10);
    const file =
      format === 'csv'
        ? {
            body: Buffer.from(itemsCsv(data.items), 'utf8'),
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
        memoryCount: data.memories.length,
        attachmentCount: data.attachments.length,
      },
    });

    return file;
  }

  async deleteAccount(user: User, confirmation: string): Promise<void> {
    const expected = user.locale === 'en-US' ? 'DELETE ACCOUNT' : 'HAPUS AKUN';
    if (confirmation !== expected) {
      throw new BadRequestException(
        apiErrors(user.locale).accountDeleteConfirmation,
      );
    }

    const attachments = await this.source.getRepository(Attachment).find({
      where: { userId: user.id },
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
      where: { userId: user.id, kind: 'reminder' },
      withDeleted: true,
      select: { id: true },
    });

    await this.source.transaction(async (manager) => {
      // Dependants go first. The minimal soft-deleted user tombstone keeps the
      // Google identity and trial marker from being reset on a later sign-in.
      await manager.delete(AgentTurn, { userId: user.id });
      await manager.delete(Memory, { userId: user.id });
      await manager.delete(Attachment, { userId: user.id });
      await manager.delete(Item, { userId: user.id });
      await manager.delete(Message, { userId: user.id });
      await manager.delete(Payment, { userId: user.id });
      await manager.delete(Subscription, { userId: user.id });
      await manager.delete(UsageCounter, { userId: user.id });
      await manager.delete(ChannelLinkCode, { userId: user.id });
      await manager.delete(ChannelLink, { userId: user.id });
      await manager.delete(UserPreference, { userId: user.id });
      await manager.getRepository(User).update(user.id, {
        email: `deleted+${user.id}@deleted.invalid`,
        displayName: null,
        timezone: 'Asia/Jakarta',
        locale: 'id-ID',
        plan: 'free',
        planExpiresAt: null,
        primaryChannel: 'telegram',
        onboardingStep: null,
        onboardedAt: null,
      });
      await manager.getRepository(User).softDelete(user.id);
    });

    await Promise.all(
      reminderIds.map((reminder) => this.reminders.cancel(reminder.id)),
    );
    await this.audit.record({
      userId: user.id,
      actor: 'user',
      action: 'data_delete',
      target: 'account',
      metadata: {
        attachmentObjectsDeleted: objectKeys.length,
        remindersCancelled: reminderIds.length,
      },
    });
  }

  /**
   * 06 §hak subjek data promises portability, and an export full of ciphertext
   * would not be one — so vault entries come out readable. The decryption is
   * recorded as a vault read like any other, which is the point of logging
   * reads rather than logging openings of the dashboard.
   */
  private async collect(user: User) {
    const [
      preference,
      channels,
      items,
      memories,
      messages,
      attachments,
      subscription,
      payments,
      usage,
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
      this.source.getRepository(Subscription).findOneBy({ userId: user.id }),
      this.source.getRepository(Payment).find({
        where: { userId: user.id },
        order: { createdAt: 'ASC' },
      }),
      this.source.getRepository(UsageCounter).find({
        where: { userId: user.id },
        order: { period: 'ASC' },
      }),
    ]);

    const opened = await this.vault.decryptForExport(
      user,
      memories.filter((memory) => memory.isVault),
    );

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
      memories: memories.map(
        ({
          embedding: _embedding,
          contentEncrypted: _encrypted,
          ...memory
        }) => ({
          ...memory,
          content: memory.isVault
            ? (opened.get(memory.id) ?? memory.content)
            : memory.content,
        }),
      ),
      messages,
      attachments: attachments.map(
        ({ storageKey: _storageKey, ...file }) => file,
      ),
      subscription,
      payments,
      usage,
    };
  }
}

const ITEM_CSV_COLUMNS = [
  'id',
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
] as const;

export function itemsCsv(items: Item[]): string {
  const rows = items.map((item) =>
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
