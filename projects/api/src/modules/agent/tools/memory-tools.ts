import { HttpException, Injectable, Logger } from '@nestjs/common';
import { MEMORY_KINDS } from '../../../database/entities/index.js';
import {
  MemoriesService,
  MAX_RETRIEVED,
} from '../../memories/memories.service.js';
import type { ToolDefinition } from '../responses-client.js';
import type { AgentTool, ToolContext } from './agent-tool.js';

function failed(error: unknown, logger: Logger, what: string): string {
  if (error instanceof HttpException) {
    const body = error.getResponse();
    const message =
      typeof body === 'string'
        ? body
        : ((body as { message?: string | string[] }).message ?? error.message);

    return JSON.stringify({
      ok: false,
      reason: Array.isArray(message) ? message.join('; ') : message,
    });
  }

  logger.error(`${what} failed`, error);

  return JSON.stringify({ ok: false, reason: 'Terjadi gangguan teknis.' });
}

/**
 * F06 §5. The guidance about what deserves remembering lives in the
 * description, where the model reads it, rather than in a comment.
 *
 * The danger this wording defends against is a model that saves everything:
 * junk memories surface in later searches and drag the quality of every answer
 * down with them.
 */
@Injectable()
export class SaveMemoryTool implements AgentTool {
  private readonly logger = new Logger(SaveMemoryTool.name);

  constructor(private readonly memories: MemoriesService) {}

  readonly definition: ToolDefinition = {
    type: 'function',
    name: 'save_memory',
    description:
      'Simpan sesuatu yang perlu diingat jangka panjang.\n' +
      'Simpan kalau informasinya: tahan lama (bukan "hari ini capek", tapi ' +
      '"aku alergi seafood"), berguna lagi nanti (nomor rekening, preferensi ' +
      'klien, ukuran baju), atau tentang orang, tempat, dan hal yang berulang ' +
      'di hidup pengguna.\n' +
      'Jangan simpan: basa-basi percakapan, informasi yang sudah jadi item, ' +
      'atau hal yang jelas cuma relevan hari ini.',
    strict: true,
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['content', 'kind', 'importance', 'tags'],
      properties: {
        content: {
          type: 'string',
          description:
            'Kalimat utuh yang berdiri sendiri, bukan potongan percakapan',
        },
        kind: { type: 'string', enum: [...MEMORY_KINDS] },
        importance: {
          type: 'integer',
          minimum: 1,
          maximum: 5,
          description: '1 sepele, 5 penting sekali. Wajib diisi jujur.',
        },
        tags: { type: 'array', items: { type: 'string' } },
      },
    },
  };

  async run(
    args: Record<string, unknown>,
    context: ToolContext,
  ): Promise<string> {
    const content = String(args.content ?? '').trim();

    if (!content) {
      return JSON.stringify({ ok: false, reason: 'Isi memorinya kosong.' });
    }

    try {
      const { memory, merged } = await this.memories.save(context.user, {
        content,
        kind: (typeof args.kind === 'string' ? args.kind : 'fact') as never,
        importance: typeof args.importance === 'number' ? args.importance : 3,
        tags: Array.isArray(args.tags) ? args.tags.map(String) : undefined,
      });

      return JSON.stringify({
        ok: true,
        id: memory.id,
        // Worth telling the model: it should not claim to have saved something
        // new when it in fact refreshed what was already there.
        merged_with_existing: merged,
      });
    } catch (error) {
      return failed(error, this.logger, 'save_memory');
    }
  }
}

/**
 * The model-initiated half of retrieval. Context is also pulled in
 * automatically before the turn when the message looks like it refers to the
 * past (F06 §4); this is for when that was not enough.
 */
@Injectable()
export class SearchMemoryTool implements AgentTool {
  private readonly logger = new Logger(SearchMemoryTool.name);

  constructor(private readonly memories: MemoriesService) {}

  readonly definition: ToolDefinition = {
    type: 'function',
    name: 'search_memory',
    description:
      'Cari di memori dan isi dokumen pengguna. Pakai kalau pengguna bertanya ' +
      'tentang sesuatu yang pernah dia simpan atau kirim sebelumnya.',
    strict: true,
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['query'],
      properties: {
        query: {
          type: 'string',
          description:
            'Pertanyaan atau kata kunci, dengan kata-kata pengguna sendiri',
        },
      },
    },
  };

  async run(
    args: Record<string, unknown>,
    context: ToolContext,
  ): Promise<string> {
    const query = String(args.query ?? '').trim();

    if (!query) {
      return JSON.stringify({
        ok: false,
        reason: 'Kata kunci pencariannya kosong.',
      });
    }

    try {
      const hits = await this.memories.retrieve(
        context.user.id,
        query,
        MAX_RETRIEVED,
      );

      return JSON.stringify({
        ok: true,
        // An empty result is an answer. F06 and the developer instructions
        // both forbid inventing content that is not there.
        found: hits.length,
        memories: hits.map((hit) => ({
          id: hit.id,
          kind: hit.kind,
          content: hit.summary ?? hit.content,
        })),
      });
    } catch (error) {
      return failed(error, this.logger, 'search_memory');
    }
  }
}
