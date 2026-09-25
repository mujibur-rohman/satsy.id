import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { Attachment, User } from '../../../database/entities/index.js';
import type { AttachmentsRepository } from '../../attachments/attachments.repository.js';
import { AttachmentsService } from '../../attachments/attachments.service.js';
import type { ObjectStorage } from '../../attachments/object-storage.js';
import { CaptionFileTool, DeleteFileTool, DownloadFileTool, MoveFileTool, RenameFileTool, SearchFilesTool } from './file-tools.js';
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
    expect(result.files).toHaveLength(1);
  });

  it('marks additional matches beyond the ten files returned to chat', async () => {
    const files = Array.from({ length: 11 }, (_, index) => ({
      id: `file-${index}`, filename: `KTP-${index}.pdf`, storageKey: `private/${index}`,
    }));
    const tool = new SearchFilesTool({ searchFiles: vi.fn().mockResolvedValue(files) } as unknown as AttachmentsRepository);
    const result = JSON.parse(await tool.run({ query: 'KTP' }, context));
    expect(result.files).toHaveLength(10);
    expect(result.hasMore).toBe(true);
  });

  function download(file: Partial<Attachment> | null, webAppUrl = 'https://satsy.test') {
    const findOneOrFail = vi.fn(async () => {
      if (!file) throw new NotFoundException();
      return file;
    });
    const signedUrl = vi
      .fn()
      .mockResolvedValue('https://storage.example/signed');
    const update = vi.fn().mockResolvedValue(undefined);
    const service = new AttachmentsService(
      { findOneOrFail, update } as unknown as AttachmentsRepository,
      {} as unknown as FoldersService,
      { isConfigured: true, signedUrl } as unknown as ObjectStorage,
      {
        get: () => ({ webAppUrl }),
      } as unknown as ConfigService,
    );
    return { tool: new DownloadFileTool(service), signedUrl, findOneOrFail, update };
  }

  it('returns a Satsy page for a large file without exposing storage URL', async () => {
    const { tool, signedUrl, findOneOrFail, update } = download({
      id,
      filename: 'large.pdf',
      storageKey: 'private/key',
      sizeBytes: String(11 * 1024 * 1024),
    });
    const attachFile = vi.fn();
    const result = JSON.parse(await tool.run({ id }, { ...context, attachFile }));
    expect(findOneOrFail).toHaveBeenCalledWith('user-1', { id });
    expect(signedUrl).not.toHaveBeenCalled();
    expect(attachFile).not.toHaveBeenCalled();
    expect(update).toHaveBeenCalledWith('user-1', { id }, {
      shareToken: expect.any(String),
      sharedAt: expect.any(Date),
    });
    expect(result).toMatchObject({
      ok: true,
      delivery: 'link',
      filename: 'large.pdf',
    });
    expect(result.url).toMatch(/^https:\/\/satsy\.test\/f\/[A-Za-z0-9_-]+$/u);
  });

  it('returns a localhost Satsy link for a large file in local development', async () => {
    const { tool, update } = download({
      id,
      filename: 'large.pdf',
      storageKey: 'private/key',
      sizeBytes: String(11 * 1024 * 1024),
    }, 'http://localhost:3000');
    const attachFile = vi.fn();
    const result = JSON.parse(await tool.run({ id }, { ...context, attachFile }));
    expect(result).toMatchObject({ ok: true, delivery: 'link', filename: 'large.pdf' });
    expect(result.url).toMatch(/^http:\/\/localhost:3000\/f\/[A-Za-z0-9_-]+$/u);
    expect(update).toHaveBeenCalledOnce();
    expect(attachFile).not.toHaveBeenCalled();
  });

  it('renames a stored file while preserving its extension', async () => {
    const storedFile = vi.fn().mockResolvedValue({ id, filename: 'KTP.pdf', storageKey: 'private/key' });
    const update = vi.fn().mockResolvedValue(undefined);
    const tool = new RenameFileTool({ storedFile, update } as unknown as AttachmentsService);
    const result = JSON.parse(await tool.run({ id, filename: 'ktp-2' }, context));
    expect(update).toHaveBeenCalledWith('user-1', id, { filename: 'ktp-2.pdf' });
    expect(result).toEqual({ ok: true, id, kind: 'file', oldFilename: 'KTP.pdf', filename: 'ktp-2.pdf' });
  });

  it('rejects an invalid new filename before changing a stored file', async () => {
    const update = vi.fn();
    const tool = new RenameFileTool({ update } as unknown as AttachmentsService);
    expect(JSON.parse(await tool.run({ id, filename: '../KTP.pdf' }, context)).ok).toBe(false);
    expect(update).not.toHaveBeenCalled();
  });

  it('moves a saved file into Dokumen without changing its name', async () => {
    const storedFile = vi.fn().mockResolvedValue({ id, filename: 'ktp-2.jpeg', folderId: 'old-folder' });
    const update = vi.fn().mockResolvedValue(undefined);
    const list = vi.fn().mockResolvedValue([{ id: 'document-folder', name: 'Dokumen' }]);
    const tool = new MoveFileTool(
      { storedFile, update } as unknown as AttachmentsService,
      { list } as unknown as FoldersService,
    );
    const result = JSON.parse(await tool.run({ id, folder: 'dokumen' }, context));
    expect(result).toEqual({ ok: true, id, kind: 'file', filename: 'ktp-2.jpeg', folder: 'Dokumen', folderId: 'document-folder' });
    expect(update).toHaveBeenCalledWith('user-1', id, { folderId: 'document-folder' });
  });

  it('moves an owned stored file to Trash', async () => {
    const storedFile = vi.fn().mockResolvedValue({ id, filename: 'gang masjid 48.mp3' });
    const trash = vi.fn().mockResolvedValue(undefined);
    const tool = new DeleteFileTool({ storedFile, trash } as unknown as AttachmentsService);
    expect(JSON.parse(await tool.run({ id }, context))).toEqual({
      ok: true, id, kind: 'file', filename: 'gang masjid 48.mp3',
    });
    expect(storedFile).toHaveBeenCalledWith('user-1', id);
    expect(trash).toHaveBeenCalledWith('user-1', id);
  });

  it('adds a follow-up description to the owned photo caption', async () => {
    const storedFile = vi.fn().mockResolvedValue({ id, filename: 'image.jpg', sourceCaption: null });
    const update = vi.fn().mockResolvedValue(undefined);
    const tool = new CaptionFileTool(
      { storedFile } as unknown as AttachmentsService,
      { update } as unknown as AttachmentsRepository,
    );
    expect(JSON.parse(await tool.run({ id, caption: 'poster human' }, context))).toMatchObject({ ok: true, caption: 'poster human' });
    expect(update).toHaveBeenCalledWith('user-1', { id }, { sourceCaption: 'poster human' });
  });

  it('queues the original file without generating a URL when attachments are supported', async () => {
    const { tool, signedUrl } = download({
      id,
      filename: 'logo.png',
      storageKey: 'private/key',
      sizeBytes: '102400',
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

  it('uses the Satsy page when document attachment delivery is unavailable', async () => {
    const { tool, signedUrl } = download({
      id,
      filename: 'logo.png',
      storageKey: 'private/key',
      sizeBytes: '102400',
    });
    const result = JSON.parse(await tool.run({ id }, context));
    expect(result.url).toMatch(/^https:\/\/satsy\.test\/f\//u);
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
