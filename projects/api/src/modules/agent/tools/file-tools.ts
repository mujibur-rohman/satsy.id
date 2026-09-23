import { Injectable } from '@nestjs/common';
import { AttachmentsRepository } from '../../attachments/attachments.repository.js';
import { AttachmentsService } from '../../attachments/attachments.service.js';
import type { ToolDefinition } from '../responses-client.js';
import type { AgentTool, ToolContext } from './agent-tool.js';

@Injectable()
export class SearchFilesTool implements AgentTool {
  constructor(private readonly attachments: AttachmentsRepository) {}

  readonly definition: ToolDefinition = {
    type: 'function',
    name: 'search_files',
    description:
      'Find uploaded files by filename, caption, or content keywords. Empty query lists recent files. Generic request words such as foto, gambar, berikan, and saya are ignored. Returns metadata only; ask the user to choose when several match.',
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
        files: files.map((file) => ({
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
      'Retrieve an original file requested by the user using an id from search_files. When attachment delivery is available, queues the original file for sending with your reply; do not include a download link. Otherwise returns a temporary download URL.',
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
      if (context.attachFile) {
        const file = await this.attachments.storedFile(
          context.user.id,
          args.id,
        );
        context.attachFile(file.id);
        return JSON.stringify({
          ok: true,
          delivery: 'attachment',
          filename: file.filename,
        });
      }
      return JSON.stringify({
        ok: true,
        ...(await this.attachments.downloadUrl(context.user.id, args.id)),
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
