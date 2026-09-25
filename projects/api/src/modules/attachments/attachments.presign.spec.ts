import { describe, expect, it, vi } from 'vitest';
import type { ConfigService } from '@nestjs/config';
import type { User } from '../../database/entities/index.js';
import { AttachmentsService } from './attachments.service.js';
import type { AttachmentsRepository } from './attachments.repository.js';
import type { FoldersService } from './folders.service.js';
import type { ObjectStorage } from './object-storage.js';

const user = { id: 'user-1', plan: 'pro', planExpiresAt: null } as User;
const file = {
  filename: 'Laporan.pdf',
  mimeType: 'application/pdf',
  sizeBytes: 30 * 1024 * 1024,
  folderId: null,
};

function setup() {
  const signedPutUrl = vi.fn(async (key: string) => ({
    url: `https://bucket.test/${key}?signed=1`,
    headers: { 'Content-Type': 'application/pdf' },
  }));
  const stat = vi.fn(async () => ({ sizeBytes: file.sizeBytes, contentType: file.mimeType }));
  const remove = vi.fn(async () => undefined);
  const copy = vi.fn(async () => undefined);
  const create = vi.fn(async (_userId: string, data: Record<string, unknown>) => ({ id: 'file-1', ...data }));
  const attachments = {
    storageUsedBytes: vi.fn(async () => 0),
    findOne: vi.fn(async () => null),
    create,
  } as unknown as AttachmentsRepository;
  const service = new AttachmentsService(
    attachments,
    { systemFolderId: vi.fn(async () => 'folder-1') } as unknown as FoldersService,
    { isConfigured: true, signedPutUrl, stat, remove, copy } as unknown as ObjectStorage,
    { getOrThrow: () => ({ secret: 'test-secret', webAppUrl: 'https://satsy.id' }) } as unknown as ConfigService,
  );
  return { service, signedPutUrl, stat, remove, copy, create };
}

describe('presigned web upload', () => {
  it('issues a direct PUT URL and registers only a matching stored object', async () => {
    const { service, signedPutUrl, copy, create } = setup();
    const ticket = await service.presignUpload(user, file);
    expect(ticket.headers).toEqual({ 'Content-Type': 'application/pdf' });
    expect(ticket.url).toContain('https://bucket.test/tmp-uploads/user-1/');
    expect(signedPutUrl).toHaveBeenCalledWith(
      expect.stringMatching(/^tmp-uploads\/user-1\/[a-f0-9]{48}$/u),
      'application/pdf',
      file.sizeBytes,
      900,
    );

    const result = await service.completeUpload(user, ticket.token);
    expect(result).toMatchObject({ filename: 'Laporan.pdf', sizeBytes: String(file.sizeBytes) });
    expect(create).toHaveBeenCalledWith('user-1', expect.objectContaining({
      sha256: null,
      storageKey: expect.stringMatching(/^attachments\/user-1\/web\//u),
    }));
    expect(copy).toHaveBeenCalledWith(
      expect.stringMatching(/^tmp-uploads\/user-1\//u),
      expect.stringMatching(/^attachments\/user-1\/web\//u),
    );
  });

  it('rejects files above 50 MB before signing', async () => {
    const { service, signedPutUrl } = setup();
    await expect(service.presignUpload(user, { ...file, sizeBytes: 50 * 1024 * 1024 + 1 }))
      .rejects.toThrow();
    expect(signedPutUrl).not.toHaveBeenCalled();
  });

  it('refuses an object with a mismatched size and removes it', async () => {
    const { service, stat, remove, create } = setup();
    const ticket = await service.presignUpload(user, file);
    stat.mockResolvedValue({ sizeBytes: 51 * 1024 * 1024, contentType: file.mimeType });
    await expect(service.completeUpload(user, ticket.token)).rejects.toThrow();
    expect(remove).toHaveBeenCalledOnce();
    expect(create).not.toHaveBeenCalled();
  });

  it('binds completion to the user who requested the URL', async () => {
    const { service, stat } = setup();
    const ticket = await service.presignUpload(user, file);
    await expect(service.completeUpload({ ...user, id: 'user-2' }, ticket.token)).rejects.toThrow();
    expect(stat).not.toHaveBeenCalled();
  });
});
