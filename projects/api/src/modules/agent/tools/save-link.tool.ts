import { Injectable } from '@nestjs/common';
import { AttachmentsRepository } from '../../attachments/attachments.repository.js';
import { FoldersService } from '../../attachments/folders.service.js';
import { findLinks } from '../../ingest/links.js';
import type { ToolDefinition } from '../responses-client.js';
import type { AgentTool, ToolContext } from './agent-tool.js';

@Injectable()
export class SaveLinkTool implements AgentTool {
  constructor(
    private readonly attachments: AttachmentsRepository,
    private readonly folders: FoldersService,
  ) {}

  readonly definition: ToolDefinition = {
    type: 'function',
    name: 'save_pending_link',
    description: 'Save a pasted URL after the user answers the pending description question. Available only when the conversation has a pending URL.',
    strict: true,
    parameters: {
      type: 'object', additionalProperties: false,
      required: ['url', 'description'],
      properties: { url: { type: 'string' }, description: { type: 'string' } },
    },
  };

  async run(args: Record<string, unknown>, context: ToolContext): Promise<string> {
    const url = args.url;
    const description = typeof args.description === 'string' ? args.description.trim() : '';
    if (typeof url !== 'string' || url !== context.pendingLink ||
        findLinks(url)[0] !== url || !description || description.length > 500 ||
        !context.messageId) {
      return JSON.stringify({ ok: false, reason: 'No described link is pending.' });
    }
    try {
      const existing = (await this.attachments.forMessage(context.user.id, context.messageId))
        .find((row) => row.channelMediaId === url && row.mimeType === 'text/uri-list');
      if (existing) return JSON.stringify({ ok: true, id: existing.id, url });
      const row = await this.attachments.create(context.user.id, {
        folderId: await this.folders.systemFolderId(context.user.id, 'link'),
        channelMediaId: url,
        sourceMessageId: context.messageId,
        filename: new URL(url).hostname,
        mimeType: 'text/uri-list',
        sizeBytes: '0',
        description,
        sourceCaption: description,
        extractedText: description,
        extractionStatus: 'done',
      });
      return JSON.stringify({ ok: true, id: row.id, url });
    } catch {
      return JSON.stringify({ ok: false, reason: 'The link could not be saved.' });
    }
  }
}
