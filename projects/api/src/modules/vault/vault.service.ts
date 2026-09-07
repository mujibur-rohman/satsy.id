import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { apiErrors } from '../../common/copy/api-errors.copy.js';
import type {
  Attachment,
  Memory,
  User,
} from '../../database/entities/index.js';
import { AttachmentsRepository } from '../attachments/attachments.repository.js';
import { ObjectStorage } from '../attachments/object-storage.js';
import { AuditLogService } from '../audit/audit-log.service.js';
import { Embedder } from '../memories/embedder.js';
import { MemoriesRepository } from '../memories/memories.repository.js';
import { isProActive, storageLimitBytes } from '../users/plan.js';
import { vaultCopy } from './vault.copy.js';
import { detectSensitive, type SensitiveMatch } from './sensitive.js';
import {
  VaultCipher,
  VaultDecryptionError,
  VaultUnavailableError,
} from './vault-cipher.js';

/** Long enough to click, short enough that a copied link is stale (F07 §5). */
const DOWNLOAD_TTL_SECONDS = 120;

/** 03 §migrasi & retensi, same rule the rest of memory follows. */
const FREE_PLAN_RETENTION_DAYS = 30;

export interface VaultEntryInput {
  title: string;
  content: string;
  tags?: string[];
  importance?: number;
}

export interface OpenedVaultEntry {
  id: string;
  title: string;
  content: string;
  tags: string[];
  createdAt: Date;
  updatedAt: Date;
}

/** Where the request came from. It ends up in `audit_log.metadata`. */
export type VaultActor = 'chat' | 'dashboard' | 'export';

/**
 * F07. Everything that reads or writes vault content goes through here, so
 * there is exactly one place that decrypts, exactly one place that encrypts,
 * and exactly one place that writes the audit entry.
 *
 * The isolation this feature promises is not enforced here, though — it is
 * enforced in `memories.repository.ts`, where the routine queries filter
 * `is_vault = false`, and in the check constraint that keeps plaintext out of
 * the searchable column in the first place. A service can be bypassed by the
 * next repository somebody writes; a constraint cannot.
 */
@Injectable()
export class VaultService {
  private readonly logger = new Logger(VaultService.name);

  constructor(
    private readonly memories: MemoriesRepository,
    private readonly attachments: AttachmentsRepository,
    private readonly cipher: VaultCipher,
    private readonly embedder: Embedder,
    private readonly storage: ObjectStorage,
    private readonly audit: AuditLogService,
  ) {}

  get isConfigured(): boolean {
    return this.cipher.isConfigured;
  }

  /**
   * Titles and tags, never content. This is the answer to `/brankas` and to
   * the dashboard's list — F07 §8 wants a user who forgot what is in there to
   * be able to look without opening anything.
   */
  list(
    userId: string,
    query?: string,
    limit = 50,
    offset = 0,
  ): Promise<[Memory[], number]> {
    return this.memories.listVault(userId, { query, limit, offset });
  }

  async create(user: User, input: VaultEntryInput): Promise<Memory> {
    const copy = vaultCopy(user.locale);
    const errors = apiErrors(user.locale);
    this.requireKey(user.locale);

    const title = input.title.trim();
    const content = input.content.trim();

    if (!title) throw new BadRequestException(errors.noteTitleRequired);
    if (!content) throw new BadRequestException(copy.contentRequired);

    const memory = await this.memories.create(user.id, {
      // Empty, not the content. The constraint in the migration rejects the
      // row otherwise, which is the point of having it.
      content: '',
      contentEncrypted: this.cipher.encrypt(content.slice(0, 20_000), user.id),
      isVault: true,
      summary: title.slice(0, 500),
      kind: 'note',
      importance: input.importance ?? 4,
      tags: input.tags ?? [],
      embedding: null,
      expiresAt: this.expiryFor(user),
    });

    await this.audit.record({
      userId: user.id,
      actor: 'user',
      action: 'vault_write',
      target: memory.id,
      metadata: { title: memory.summary, operation: 'create' },
    });

    return memory;
  }

  /**
   * The only path that turns ciphertext back into words, and it always leaves
   * a row in `audit_log` behind it (F07 §6).
   */
  async open(
    user: User,
    id: string,
    via: VaultActor = 'chat',
  ): Promise<OpenedVaultEntry> {
    const copy = vaultCopy(user.locale);
    const errors = apiErrors(user.locale);
    this.requireKey(user.locale);

    const entry = await this.memories.findVaultEntry(user.id, id);

    if (!entry?.contentEncrypted) {
      throw new NotFoundException(
        errors.notFound(
          user.locale === 'en-US' ? 'Vault entry' : 'Isi brankas',
        ),
      );
    }

    const content = this.decrypt(entry, user.id, user.locale);

    await this.audit.record({
      userId: user.id,
      actor: 'user',
      action: 'vault_read',
      target: entry.id,
      metadata: { title: entry.summary, via },
    });

    return {
      id: entry.id,
      title: entry.summary ?? copy.untitled,
      content,
      tags: entry.tags,
      createdAt: entry.createdAt,
      updatedAt: entry.updatedAt,
    };
  }

  /**
   * Moves an ordinary memory in. F07 §8: the miss case matters as much as the
   * hit — something saved in the open last week has to be lockable today.
   *
   * Every trace of the plaintext goes in the same statement: the content is
   * emptied and the embedding dropped, so nothing is left for the hybrid
   * search to match on even for the instant between two writes.
   */
  async mark(user: User, id: string): Promise<Memory> {
    this.requireKey(user.locale);

    const memory = await this.memories.findOneOrFail(user.id, { id });

    if (memory.isVault) {
      return memory;
    }

    await this.memories.update(
      user.id,
      { id },
      {
        isVault: true,
        contentEncrypted: this.cipher.encrypt(memory.content, user.id),
        content: '',
        embedding: null,
        summary: memory.summary?.trim() || titleFrom(memory.content),
      },
    );

    await this.audit.record({
      userId: user.id,
      actor: 'user',
      action: 'vault_write',
      target: id,
      metadata: { title: memory.summary, operation: 'mark' },
    });

    return this.memories.findOneOrFail(user.id, { id });
  }

  /**
   * The undo behind every automatic marking (F07 §4). Erring towards the vault
   * is only acceptable while this is one tap away, so it is not an admin
   * operation or a support request — it is a tool the agent can call.
   */
  async unmark(user: User, id: string): Promise<Memory> {
    const entry = await this.memories.findVaultEntry(user.id, id);

    if (!entry?.contentEncrypted) {
      throw new NotFoundException(
        apiErrors(user.locale).notFound(
          user.locale === 'en-US' ? 'Vault entry' : 'Isi brankas',
        ),
      );
    }

    const content = this.decrypt(entry, user.id, user.locale);

    await this.memories.update(
      user.id,
      { id },
      { isVault: false, contentEncrypted: null, content },
    );

    // Back in the open means back in search, which means it needs an embedding
    // again. A failure here costs findability, not the row, so it is logged
    // and swallowed rather than rolled back.
    try {
      const embedding = await this.embedder.embed(
        `${entry.summary ?? ''}\n${content}`,
      );

      await this.memories.setEmbedding(id, embedding);
    } catch (error) {
      this.logger.warn(
        `Could not re-embed memory ${id} after leaving the vault: ${String(error)}`,
      );
    }

    await this.audit.record({
      userId: user.id,
      actor: 'user',
      action: 'vault_write',
      target: id,
      metadata: { title: entry.summary, operation: 'unmark' },
    });

    return this.memories.findOneOrFail(user.id, { id });
  }

  /**
   * Editing what is inside. The content is re-encrypted rather than patched:
   * GCM has no way to change part of a ciphertext, and pretending otherwise is
   * how nonce reuse gets invented by accident.
   */
  async update(
    user: User,
    id: string,
    input: Partial<VaultEntryInput>,
  ): Promise<Memory> {
    this.requireKey(user.locale);

    const entry = await this.memories.findVaultEntry(user.id, id);

    if (!entry) {
      throw new NotFoundException(
        apiErrors(user.locale).notFound(
          user.locale === 'en-US' ? 'Vault entry' : 'Isi brankas',
        ),
      );
    }

    const content = input.content?.trim();

    await this.memories.update(
      user.id,
      { id },
      {
        ...(input.title !== undefined && {
          summary: input.title.trim().slice(0, 500),
        }),
        ...(content !== undefined && {
          contentEncrypted: this.cipher.encrypt(
            content.slice(0, 20_000),
            user.id,
          ),
        }),
        ...(input.tags !== undefined && { tags: input.tags }),
        ...(input.importance !== undefined && { importance: input.importance }),
      },
    );

    await this.audit.record({
      userId: user.id,
      actor: 'user',
      action: 'vault_write',
      target: id,
      metadata: { title: entry.summary, operation: 'update' },
    });

    return this.memories.findOneOrFail(user.id, { id });
  }

  async remove(user: User, id: string): Promise<void> {
    const entry = await this.memories.findVaultEntry(user.id, id);

    if (!entry) {
      throw new NotFoundException(
        apiErrors(user.locale).notFound(
          user.locale === 'en-US' ? 'Vault entry' : 'Isi brankas',
        ),
      );
    }

    await this.memories.softDelete(user.id, { id });
    await this.audit.record({
      userId: user.id,
      actor: 'user',
      action: 'vault_write',
      target: id,
      metadata: { title: entry.summary, operation: 'delete' },
    });
  }

  /**
   * What the account is using against the plan's ceiling (F07 §5). The
   * dashboard shows it, and the refusal copy of F07 §6 leans on it to explain
   * a rejected upload in terms the user can act on.
   */
  async storageUsage(user: User): Promise<{
    usedBytes: number;
    limitBytes: number;
    fileCount: number;
  }> {
    const [usedBytes, fileCount] = await Promise.all([
      this.attachments.storageUsedBytes(user.id),
      this.attachments.storedFileCount(user.id),
    ]);

    return { usedBytes, limitBytes: storageLimitBytes(user), fileCount };
  }

  /** The largest files first — the answer to "what should I delete?". */
  largestFiles(userId: string, limit = 10): Promise<Attachment[]> {
    return this.attachments.largest(userId, limit);
  }

  /** The files kept behind the same door, newest first. */
  listFiles(userId: string, limit = 50, offset = 0) {
    return this.attachments.pageVault(userId, { limit, offset });
  }

  async markFile(
    user: User,
    id: string,
    isVault: boolean,
  ): Promise<Attachment> {
    await this.attachments.findOneOrFail(user.id, { id });
    await this.attachments.update(user.id, { id }, { isVault });
    await this.audit.record({
      userId: user.id,
      actor: 'user',
      action: 'vault_write',
      target: id,
      metadata: { operation: isVault ? 'mark_file' : 'unmark_file' },
    });

    return this.attachments.findOneOrFail(user.id, { id });
  }

  /**
   * A link to a vault file. Shorter-lived than the ordinary one, and logged —
   * handing out a URL to a photo of somebody's KTP is a read of vault content
   * even though no ciphertext was touched.
   */
  async fileUrl(
    user: User,
    id: string,
    via: VaultActor = 'dashboard',
  ): Promise<{ url: string; expiresAt: string }> {
    const attachment = await this.attachments.findOneOrFail(user.id, {
      id,
      isVault: true,
    });

    if (!attachment.storageKey || !this.storage.isConfigured) {
      throw new NotFoundException(
        apiErrors(user.locale).notFound(
          user.locale === 'en-US' ? 'File' : 'Berkas',
        ),
      );
    }

    const url = await this.storage.signedUrl(
      attachment.storageKey,
      DOWNLOAD_TTL_SECONDS,
    );

    await this.audit.record({
      userId: user.id,
      actor: 'user',
      action: 'vault_read',
      target: id,
      metadata: { filename: attachment.filename, via },
    });

    return {
      url,
      expiresAt: new Date(
        Date.now() + DOWNLOAD_TTL_SECONDS * 1000,
      ).toISOString(),
    };
  }

  /**
   * What the automatic detection of F07 §4 sees, exposed so that callers can
   * decide what to do about it. Deliberately not "detect and act": the reply
   * has to tell the user *why* something was locked, and that means the reason
   * has to travel back up.
   */
  detect(text: string): SensitiveMatch | null {
    return this.cipher.isConfigured ? detectSensitive(text) : null;
  }

  /**
   * Plaintext for the data export of 06 §hak subjek data. Portability is not
   * optional and an export full of ciphertext would be a fake one — so the
   * content is decrypted, and the export is recorded as a vault read like any
   * other.
   */
  async decryptForExport(
    user: User,
    entries: Memory[],
  ): Promise<Map<string, string>> {
    const opened = new Map<string, string>();
    const copy = vaultCopy(user.locale);

    if (entries.length === 0) {
      return opened;
    }

    for (const entry of entries) {
      if (!entry.contentEncrypted) continue;

      try {
        opened.set(
          entry.id,
          this.cipher.decrypt(entry.contentEncrypted, user.id),
        );
      } catch (error) {
        this.logger.error(
          `Could not decrypt memory ${entry.id} for export: ${String(error)}`,
        );
        opened.set(entry.id, copy.undecryptable);
      }
    }

    await this.audit.record({
      userId: user.id,
      actor: 'user',
      action: 'vault_read',
      target: 'export',
      metadata: { entryCount: opened.size, via: 'export' },
    });

    return opened;
  }

  private decrypt(entry: Memory, userId: string, locale?: string): string {
    try {
      return this.cipher.decrypt(entry.contentEncrypted!, userId);
    } catch (error) {
      if (error instanceof VaultDecryptionError) {
        this.logger.error(
          `Vault entry ${entry.id} will not open: ${error.message}`,
        );

        throw new ServiceUnavailableException(vaultCopy(locale).undecryptable);
      }

      throw error;
    }
  }

  /**
   * Refusing is the whole point. An instance without a key must not fall back
   * to storing a bank number in the clear because encrypting it was
   * inconvenient — the user asked for the opposite of that.
   */
  private requireKey(locale?: string): void {
    if (!this.cipher.isConfigured) {
      throw new ServiceUnavailableException(vaultCopy(locale).notConfigured);
    }
  }

  private expiryFor(user: User): Date | null {
    return isProActive(user)
      ? null
      : new Date(Date.now() + FREE_PLAN_RETENTION_DAYS * 86_400_000);
  }
}

export { VaultUnavailableError };

function titleFrom(content: string): string {
  return content.split('\n')[0].trim().slice(0, 80) || 'Tanpa judul';
}
