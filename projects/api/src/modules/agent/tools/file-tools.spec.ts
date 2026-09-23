import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { Attachment, User } from '../../../database/entities/index.js';
import type { AttachmentsRepository } from '../../attachments/attachments.repository.js';
import { AttachmentsService } from '../../attachments/attachments.service.js';
import type { ObjectStorage } from '../../attachments/object-storage.js';
import { DownloadFileTool, SearchFilesTool } from './file-tools.js';
import type { ConfigService } from '@nestjs/config';
import type { FoldersService } from '../../attachments/folders.service.js';

const id = '11111111-1111-4111-8111-111111111111';
const context = { user: { id: 'user-1' } as User, now: new Date() };

describe('file retrieval through chat', () => {
  it('returns original-file metadata without copying extracted content into the response', async () => {
    const searchFiles = vi.fn().mockResolvedValue([
      {
        id,
        filename: 'Formulir_SPTJM_Kelahiran.pdf',
        storageKey: 'private/key',
        extractedText: 'Document content',
        description: 'Formulir pernyataan kelahiran.',
        detectedType: 'form',
        sourceCaption: 'form kelahiran anak',
      },
      { id: 'missing', filename: 'report.pdf', storageKey: null },
    ]);
    const tool = new SearchFilesTool({
      searchFiles,
    } as unknown as AttachmentsRepository);
    const result = JSON.parse(await tool.run({ query: 'SPTJM' }, context));
    expect(searchFiles).toHaveBeenCalledWith('user-1', 'SPTJM');
    expect(result.files[0]).toEqual({
      id,
      filename: 'Formulir_SPTJM_Kelahiran.pdf',
      description: 'Formulir pernyataan kelahiran.',
      detectedType: 'form',
      sourceCaption: 'form kelahiran anak',
      downloadable: true,
    });
    expect(result.files[1].downloadable).toBe(false);
  });

  function download(file: Partial<Attachment> | null) {
    const findOneOrFail = vi.fn(async () => {
      if (!file) throw new NotFoundException();
      return file;
    });
    const signedUrl = vi
      .fn()
      .mockResolvedValue('https://storage.example/signed');
    const service = new AttachmentsService(
      { findOneOrFail } as unknown as AttachmentsRepository,
      {} as unknown as FoldersService,
      { isConfigured: true, signedUrl } as unknown as ObjectStorage,
      {
        get: () => ({ webAppUrl: 'https://satsy.test' }),
      } as unknown as ConfigService,
    );
    return { tool: new DownloadFileTool(service), signedUrl, findOneOrFail };
  }

  it('issues a short-lived URL for the requesting user’s original file', async () => {
    const { tool, signedUrl, findOneOrFail } = download({
      storageKey: 'private/key',
    });
    const result = JSON.parse(await tool.run({ id }, context));
    expect(findOneOrFail).toHaveBeenCalledWith('user-1', { id });
    expect(signedUrl).toHaveBeenCalledWith('private/key', 300);
    expect(result).toMatchObject({
      ok: true,
      url: 'https://storage.example/signed',
    });
  });

  it('queues the original file without generating a URL when attachments are supported', async () => {
    const { tool, signedUrl } = download({
      id,
      filename: 'logo.png',
      storageKey: 'private/key',
    });
    const attachFile = vi.fn();
    const result = JSON.parse(
      await tool.run({ id }, { ...context, attachFile }),
    );
    expect(attachFile).toHaveBeenCalledWith(id);
    expect(result).toEqual({
      ok: true,
      delivery: 'attachment',
      filename: 'logo.png',
    });
    expect(signedUrl).not.toHaveBeenCalled();
  });

  it.each([null, { storageKey: null }])(
    'does not issue a link for missing or unretained files: %j',
    async (file) => {
      const { tool, signedUrl } = download(file);
      expect(JSON.parse(await tool.run({ id }, context)).ok).toBe(false);
      expect(signedUrl).not.toHaveBeenCalled();
      const attachFile = vi.fn();
      expect(
        JSON.parse(await tool.run({ id }, { ...context, attachFile })).ok,
      ).toBe(false);
      expect(attachFile).not.toHaveBeenCalled();
    },
  );
});
