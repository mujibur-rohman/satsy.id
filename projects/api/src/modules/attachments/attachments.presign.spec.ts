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
  const stat = vi.fn(
    async (): Promise<{ sizeBytes: number; contentType: string } | null> => ({
      sizeBytes: file.sizeBytes,
      contentType: file.mimeType,
    }),
  );
  const remove = vi.fn(async () => undefined);
  const copy = vi.fn(async () => undefined);
  const createMultipart = vi.fn(async () => 'multipart-1');
  const signedPartUrl = vi.fn(async () => 'https://bucket.test/part');
  const completeMultipart = vi.fn(async () => undefined);
  const abortMultipart = vi.fn(async () => undefined);
  const create = vi.fn(
    async (_userId: string, data: Record<string, unknown>) => ({
      id: 'file-1',
      ...data,
    }),
  );
  const attachments = {
    storageUsedBytes: vi.fn(async () => 0),
    findOne: vi.fn(async () => null),
    create,
  } as unknown as AttachmentsRepository;
  const service = new AttachmentsService(
    attachments,
    {
      systemFolderId: vi.fn(async () => 'folder-1'),
    } as unknown as FoldersService,
    {
      isConfigured: true,
      signedPutUrl,
      stat,
      remove,
      copy,
      createMultipart,
      signedPartUrl,
      completeMultipart,
      abortMultipart,
    } as unknown as ObjectStorage,
    {
      getOrThrow: () => ({
        secret: 'test-secret',
        webAppUrl: 'https://satsy.id',
      }),
    } as unknown as ConfigService,
  );
  return {
    service,
    signedPutUrl,
    stat,
    remove,
    copy,
    create,
    createMultipart,
    signedPartUrl,
    completeMultipart,
    abortMultipart,
  };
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
    expect(result).toMatchObject({
      filename: 'Laporan.pdf',
      sizeBytes: String(file.sizeBytes),
    });
    expect(create).toHaveBeenCalledWith(
      'user-1',
      expect.objectContaining({
        sha256: null,
        storageKey: expect.stringMatching(/^attachments\/user-1\/web\//u),
      }),
    );
    expect(copy).toHaveBeenCalledWith(
      expect.stringMatching(/^tmp-uploads\/user-1\//u),
      expect.stringMatching(/^attachments\/user-1\/web\//u),
    );
  });

  it('rejects files above 50 MB before signing', async () => {
    const { service, signedPutUrl } = setup();
    await expect(
      service.presignUpload(user, { ...file, sizeBytes: 50 * 1024 * 1024 + 1 }),
    ).rejects.toThrow();
    expect(signedPutUrl).not.toHaveBeenCalled();
  });

  it('refuses an object with a mismatched size and removes it', async () => {
    const { service, stat, remove, create } = setup();
    const ticket = await service.presignUpload(user, file);
    stat.mockResolvedValue({
      sizeBytes: 51 * 1024 * 1024,
      contentType: file.mimeType,
    });
    await expect(service.completeUpload(user, ticket.token)).rejects.toThrow();
    expect(remove).toHaveBeenCalledOnce();
    expect(create).not.toHaveBeenCalled();
  });

  it('binds completion to the user who requested the URL', async () => {
    const { service, stat } = setup();
    const ticket = await service.presignUpload(user, file);
    await expect(
      service.completeUpload({ ...user, id: 'user-2' }, ticket.token),
    ).rejects.toThrow();
    expect(stat).not.toHaveBeenCalled();
  });
});

describe('resumable multipart upload', () => {
  it('accepts a file above the old 50 MB limit and registers it without copying', async () => {
    const {
      service,
      stat,
      createMultipart,
      signedPartUrl,
      completeMultipart,
      copy,
      create,
    } = setup();
    const large = { ...file, sizeBytes: 80 * 1024 * 1024 };
    stat.mockResolvedValueOnce(null);
    stat.mockResolvedValue({
      sizeBytes: large.sizeBytes,
      contentType: large.mimeType,
    });
    const session = await service.startMultipartUpload(user, large);
    expect(session.partSize).toBe(16 * 1024 * 1024);
    expect(createMultipart).toHaveBeenCalledWith(
      expect.stringMatching(/^attachments\/user-1\/web\//u),
      large.mimeType,
    );
    await service.signMultipartPart(user, session.token, session.uploadId, 2);
    expect(signedPartUrl).toHaveBeenCalledWith(
      expect.stringMatching(/^attachments\/user-1\/web\//u),
      session.uploadId,
      2,
      900,
    );
    const result = await service.finishMultipartUpload(
      user,
      session.token,
      session.uploadId,
    );
    expect(result).toMatchObject({
      filename: large.filename,
      sizeBytes: String(large.sizeBytes),
    });
    expect(completeMultipart).toHaveBeenCalledOnce();
    expect(copy).not.toHaveBeenCalled();
    expect(create).toHaveBeenCalledOnce();
  });

  it('does not sign parts for another account or outside the file', async () => {
    const { service, signedPartUrl, abortMultipart } = setup();
    const session = await service.startMultipartUpload(user, file);
    await expect(
      service.signMultipartPart(
        { ...user, id: 'user-2' },
        session.token,
        session.uploadId,
        1,
      ),
    ).rejects.toThrow();
    await expect(
      service.signMultipartPart(user, session.token, session.uploadId, 3),
    ).rejects.toThrow();
    await expect(
      service.signMultipartPart(user, session.token, 'other-session', 1),
    ).rejects.toThrow();
    expect(signedPartUrl).not.toHaveBeenCalled();
    await service.cancelMultipartUpload(user, session.token, session.uploadId);
    expect(abortMultipart).toHaveBeenCalledOnce();
  });
});
