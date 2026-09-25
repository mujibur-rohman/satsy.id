import { Injectable } from '@nestjs/common';
import { AttachmentsRepository } from '../../attachments/attachments.repository.js';
import { AttachmentsService } from '../../attachments/attachments.service.js';
import { MAX_DOCUMENT_BYTES } from '../../ingest/media.js';
import { extname } from 'node:path';
import { FILENAME_MAX } from '../../attachments/dto/attachment.dto.js';
import { FoldersService } from '../../attachments/folders.service.js';
import type { ToolDefinition } from '../responses-client.js';
import type { AgentTool, ToolContext } from './agent-tool.js';

@Injectable()
export class SearchFilesTool implements AgentTool {
  constructor(private readonly attachments: AttachmentsRepository) {}

  readonly definition: ToolDefinition = {
    type: 'function',
    name: 'search_files',
    description:
      'Find uploaded files by filename, caption, or content keywords. Empty query lists recent files. Generic request words such as foto, gambar, berikan, and saya are ignored. Returns metadata only. When the user asks to receive files, send every matching result with download_file.',
    strict: true,
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['query'],
      properties: { query: { type: 'string' } },
    },
  };

  async run(
    args: Record<string, unknown>,
    context: ToolContext,
  ): Promise<string> {
    if (typeof args.query !== 'string' || args.query.length > 500) {
      return JSON.stringify({
        ok: false,
        reason: 'Invalid file search query.',
      });
    }
    try {
      const files = await this.attachments.searchFiles(
        context.user.id,
        args.query,
      );
      return JSON.stringify({
        ok: true,
        ...(files.length > 10 ? { hasMore: true } : {}),
        files: files.slice(0, 10).filter((file) => !!file.storageKey).map((file) => ({
          id: file.id,
          filename: file.filename,
          mimeType: file.mimeType,
          description: file.description,
          detectedType: file.detectedType,
          sourceCaption: file.sourceCaption,
          createdAt: file.createdAt,
          downloadable: !!file.storageKey,
        })),
      });
    } catch {
      return JSON.stringify({
        ok: false,
        reason: 'File search is unavailable.',
      });
    }
  }
}

@Injectable()
export class DownloadFileTool implements AgentTool {
  constructor(private readonly attachments: AttachmentsService) {}

  readonly definition: ToolDefinition = {
    type: 'function',
    name: 'download_file',
    description:
      'Retrieve an original file requested by the user using an id from search_files. On chat channels, files up to 10 MB are sent as document attachments. Larger files return a Satsy download page URL to include in your reply. Do not invent a URL.',
    strict: true,
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['id'],
      properties: { id: { type: 'string' } },
    },
  };

  async run(
    args: Record<string, unknown>,
    context: ToolContext,
  ): Promise<string> {
    if (
      typeof args.id !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        args.id,
      )
    ) {
      return JSON.stringify({
        ok: false,
        reason: 'Search for the file first with search_files.',
      });
    }
    try {
      const file = await this.attachments.storedFile(context.user.id, args.id);
      if (context.attachFile && Number(file.sizeBytes) <= MAX_DOCUMENT_BYTES) {
        context.attachFile(file.id);
        return JSON.stringify({
          ok: true,
          delivery: 'attachment',
          filename: file.filename,
        });
      }
      return JSON.stringify({
        ok: true,
        delivery: 'link',
        filename: file.filename,
        ...(await this.attachments.share(context.user.id, args.id)),
      });
    } catch {
      return JSON.stringify({
        ok: false,
        reason:
          'The original file is unavailable for download. Do not invent a URL.',
      });
    }
  }
}

@Injectable()
export class RenameFileTool implements AgentTool {
  constructor(private readonly attachments: AttachmentsService) {}

  readonly definition: ToolDefinition = {
    type: 'function',
    name: 'rename_file',
    description: 'Rename an existing stored file by id from search_files. Preserve the original extension when the new name has none. This changes only the filename, never the file contents.',
    strict: true,
    parameters: {
      type: 'object', additionalProperties: false, required: ['id', 'filename'],
      properties: { id: { type: 'string' }, filename: { type: 'string' } },
    },
  };

  async run(args: Record<string, unknown>, context: ToolContext): Promise<string> {
    if (typeof args.id !== 'string' ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu.test(args.id) ||
        typeof args.filename !== 'string') {
      return JSON.stringify({ ok: false, reason: 'Search for the stored file and provide a new filename.' });
    }
    const requested = args.filename.trim();
    if (!requested || /[/\\]/u.test(requested) ||
        [...requested].some((character) => character.charCodeAt(0) < 32)) {
      return JSON.stringify({ ok: false, reason: 'The new filename is invalid.' });
    }
    try {
      const file = await this.attachments.storedFile(context.user.id, args.id);
      const filename = extname(requested) ? requested : `${requested}${extname(file.filename)}`;
      if (filename.length > FILENAME_MAX) {
        return JSON.stringify({ ok: false, reason: 'The new filename is too long.' });
      }
      if (filename !== file.filename) await this.attachments.update(context.user.id, file.id, { filename });
      return JSON.stringify({ ok: true, id: file.id, kind: 'file', oldFilename: file.filename, filename });
    } catch {
      return JSON.stringify({ ok: false, reason: 'The stored file could not be renamed.' });
    }
  }
}

@Injectable()
export class MoveFileTool implements AgentTool {
  constructor(
    private readonly attachments: AttachmentsService,
    private readonly folders: FoldersService,
  ) {}

  readonly definition: ToolDefinition = {
    type: 'function',
    name: 'move_file',
    description: 'Move a saved file found by search_files into an existing folder by name. The filename and contents stay unchanged. If a folder name is ambiguous or missing, ask the user to specify an existing folder.',
    strict: true,
    parameters: {
      type: 'object', additionalProperties: false, required: ['id', 'folder'],
      properties: { id: { type: 'string' }, folder: { type: 'string' } },
    },
  };

  async run(args: Record<string, unknown>, context: ToolContext): Promise<string> {
    if (typeof args.id !== 'string' ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu.test(args.id) ||
        typeof args.folder !== 'string' || !args.folder.trim() || args.folder.length > 200) {
      return JSON.stringify({ ok: false, reason: 'Search for the file and provide an existing folder name.' });
    }
    try {
      const file = await this.attachments.storedFile(context.user.id, args.id);
      const folders = await this.folders.list(context.user.id);
      const requested = args.folder.trim();
      const matches = folders.filter((folder) => folder.name.localeCompare(requested, undefined, { sensitivity: 'base' }) === 0);
      if (matches.length === 0) return JSON.stringify({ ok: false, code: 'folder_not_found', reason: `Folder ${requested} does not exist.` });
      if (matches.length > 1) return JSON.stringify({ ok: false, code: 'folder_ambiguous', reason: `Several folders are named ${requested}.`, folders: matches.map((folder) => ({ id: folder.id, name: folder.name })) });
      const folder = matches[0]!;
      if (file.folderId !== folder.id) await this.attachments.update(context.user.id, file.id, { folderId: folder.id });
      return JSON.stringify({ ok: true, id: file.id, kind: 'file', filename: file.filename, folder: folder.name, folderId: folder.id });
    } catch {
      return JSON.stringify({ ok: false, reason: 'The stored file could not be moved.' });
    }
  }
}

@Injectable()
export class DeleteFileTool implements AgentTool {
  constructor(private readonly attachments: AttachmentsService) {}

  readonly definition: ToolDefinition = {
    type: 'function',
    name: 'delete_file',
    description: 'Move one saved file to Trash by id from search_files. The file can be restored from Trash. Only call for a file the user explicitly asked to delete.',
    strict: true,
    parameters: {
      type: 'object', additionalProperties: false, required: ['id'],
      properties: { id: { type: 'string' } },
    },
  };

  async run(args: Record<string, unknown>, context: ToolContext): Promise<string> {
    if (typeof args.id !== 'string' ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu.test(args.id)) {
      return JSON.stringify({ ok: false, reason: 'Search for the saved file first.' });
    }
    try {
      const file = await this.attachments.storedFile(context.user.id, args.id);
      await this.attachments.trash(context.user.id, file.id);
      return JSON.stringify({ ok: true, id: file.id, kind: 'file', filename: file.filename });
    } catch {
      return JSON.stringify({ ok: false, reason: 'The saved file could not be deleted.' });
    }
  }
}

@Injectable()
export class CaptionFileTool implements AgentTool {
  constructor(private readonly attachments: AttachmentsService, private readonly repository: AttachmentsRepository) {}

  readonly definition: ToolDefinition = {
    type: 'function', name: 'caption_file',
    description: 'Add a user-provided caption to a saved file found by search_files. The original content is unchanged.',
    strict: true,
    parameters: { type: 'object', additionalProperties: false, required: ['id', 'caption'],
      properties: { id: { type: 'string' }, caption: { type: 'string' } } },
  };

  async run(args: Record<string, unknown>, context: ToolContext): Promise<string> {
    if (typeof args.id !== 'string' ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu.test(args.id) ||
        typeof args.caption !== 'string' || !args.caption.trim() || args.caption.length > 300) {
      return JSON.stringify({ ok: false, reason: 'A stored file and short caption are required.' });
    }
    try {
      const file = await this.attachments.storedFile(context.user.id, args.id);
      const caption = args.caption.trim();
      const sourceCaption = file.sourceCaption?.split(' — ').includes(caption)
        ? file.sourceCaption
        : [file.sourceCaption, caption].filter(Boolean).join(' — ');
      if (sourceCaption !== file.sourceCaption) await this.repository.update(context.user.id, { id: file.id }, { sourceCaption });
      return JSON.stringify({ ok: true, id: file.id, kind: 'file', filename: file.filename, caption });
    } catch {
      return JSON.stringify({ ok: false, reason: 'The file caption could not be saved.' });
    }
  }
}
