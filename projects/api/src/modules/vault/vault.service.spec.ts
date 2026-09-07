import type { ConfigService } from '@nestjs/config';
import { ServiceUnavailableException } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Memory, User } from '../../database/entities/index.js';
import type { AttachmentsRepository } from '../attachments/attachments.repository.js';
import type { ObjectStorage } from '../attachments/object-storage.js';
import type { AuditEntry } from '../audit/audit-log.service.js';
import type { AuditLogService } from '../audit/audit-log.service.js';
import type { Embedder } from '../memories/embedder.js';
import type { MemoriesRepository } from '../memories/memories.repository.js';
import { VaultCipher } from './vault-cipher.js';
import { VaultService } from './vault.service.js';

const SECRET = 'BCA 1234567890 a/n Rina';
const user = {
  id: 'e9a3f1d2-0000-4000-8000-000000000001',
  plan: 'pro',
  planExpiresAt: null,
} as User;

const setup = (over: { keys?: string[] } = {}) => {
  const rows: Memory[] = [];
  const audit: AuditEntry[] = [];

  const memories = {
    create: vi.fn(async (userId: string, data: Partial<Memory>) => {
      const row = {
        id: `memory-${rows.length + 1}`,
        userId,
        tags: [],
        createdAt: new Date(),
        updatedAt: new Date(),
        ...data,
      } as Memory;
      rows.push(row);

      return row;
    }),
    update: vi.fn(async (_id: string, where: { id: string }, patch: object) => {
      Object.assign(
        rows.find((row) => row.id === where.id)!,
        patch,
      );
    }),
    findOneOrFail: vi.fn(async (_userId: string, where: { id: string }) => {
      return rows.find((row) => row.id === where.id)!;
    }),
    findVaultEntry: vi.fn(async (_userId: string, id: string) => {
      return rows.find((row) => row.id === id && row.isVault) ?? null;
    }),
    setEmbedding: vi.fn().mockResolvedValue(undefined),
    softDelete: vi.fn().mockResolvedValue(undefined),
    listVault: vi.fn(async () => [rows.filter((row) => row.isVault), 1]),
  };

  const cipher = new VaultCipher({
    getOrThrow: () => ({
      keys: over.keys ?? [randomBytes(32).toString('base64')],
    }),
  } as unknown as ConfigService);

  const service = new VaultService(
    memories as unknown as MemoriesRepository,
    {} as unknown as AttachmentsRepository,
    cipher,
    { embed: vi.fn().mockResolvedValue([0.1, 0.2]) } as unknown as Embedder,
    { isConfigured: true } as unknown as ObjectStorage,
    {
      record: vi.fn(async (entry: AuditEntry) => {
        audit.push(entry);
      }),
    } as unknown as AuditLogService,
  );

  return { service, memories, rows, audit, cipher };
};

describe('VaultService', () => {
  describe('create', () => {
    let context: ReturnType<typeof setup>;

    beforeEach(async () => {
      context = setup();
      await context.service.create(user, {
        title: 'Rekening BCA',
        content: SECRET,
      });
    });

    /**
     * The row this asserts on is the one the check constraint in the migration
     * also enforces. Both are here on purpose: the constraint stops a bad
     * write reaching disk, this stops the service quietly starting to write a
     * shape that only the constraint would have caught.
     */
    it('leaves no plaintext in the searchable columns', () => {
      const [row] = context.rows;

      expect(row.content).toBe('');
      expect(row.embedding).toBeNull();
      expect(row.isVault).toBe(true);
      expect(row.contentEncrypted!.toString('utf8')).not.toContain(
        '1234567890',
      );
    });

    it('keeps the label in the clear so the list can show it', () => {
      expect(context.rows[0].summary).toBe('Rekening BCA');
    });

    it('records the write', () => {
      expect(context.audit).toEqual([
        expect.objectContaining({
          action: 'vault_write',
          userId: user.id,
          metadata: expect.objectContaining({ operation: 'create' }),
        }),
      ]);
    });
  });

  describe('open', () => {
    it('returns the content and logs the read (F07 §6)', async () => {
      const { service, rows, audit } = setup();
      const created = await service.create(user, {
        title: 'Rekening BCA',
        content: SECRET,
      });

      const opened = await service.open(user, created.id, 'chat');

      expect(opened.content).toBe(SECRET);
      expect(rows[0].content).toBe('');
      expect(audit.at(-1)).toMatchObject({
        action: 'vault_read',
        target: created.id,
        metadata: { via: 'chat' },
      });
    });

    it('is a 404 for a memory that is not in the vault', async () => {
      const { service, memories } = setup();

      memories.findVaultEntry.mockResolvedValueOnce(null);

      await expect(service.open(user, 'memory-9')).rejects.toThrow(
        /tidak ditemukan/,
      );
    });
  });

  describe('mark', () => {
    it('empties the content and drops the embedding in one write', async () => {
      const { service, rows, memories } = setup();

      rows.push({
        id: 'memory-1',
        userId: user.id,
        content: SECRET,
        summary: 'Rekening BCA',
        isVault: false,
        tags: [],
      } as unknown as Memory);

      await service.mark(user, 'memory-1');

      const [, , patch] = memories.update.mock.calls[0];

      expect(patch).toMatchObject({
        isVault: true,
        content: '',
        embedding: null,
      });
      expect(rows[0].content).toBe('');
    });
  });

  describe('unmark — the undo behind automatic detection', () => {
    it('puts the content back and makes it searchable again', async () => {
      const { service, rows, memories } = setup();
      const created = await service.create(user, {
        title: 'Rekening BCA',
        content: SECRET,
      });

      await service.unmark(user, created.id);

      expect(rows[0].content).toBe(SECRET);
      expect(rows[0].contentEncrypted).toBeNull();
      expect(rows[0].isVault).toBe(false);
      expect(memories.setEmbedding).toHaveBeenCalledWith(created.id, [
        0.1, 0.2,
      ]);
    });
  });

  /**
   * F07 §4 is a promise about how the content is stored. An instance that
   * cannot keep that promise must say so rather than fall back to storing a
   * bank number in the clear.
   */
  it('refuses to store a secret when no key is configured', async () => {
    const { service } = setup({ keys: [] });

    await expect(
      service.create(user, { title: 'Rekening BCA', content: SECRET }),
    ).rejects.toThrow(ServiceUnavailableException);
  });

  it('detects nothing when the vault cannot be used', () => {
    const { service } = setup({ keys: [] });

    expect(service.detect('nomor rekening BCA 1234567890')).toBeNull();
  });
});
