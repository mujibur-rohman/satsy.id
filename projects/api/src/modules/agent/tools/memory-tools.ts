import { HttpException, Injectable, Logger } from '@nestjs/common';
import { MEMORY_KINDS } from '../../../database/entities/index.js';
import {
  MemoriesService,
  MAX_RETRIEVED,
} from '../../memories/memories.service.js';
import { SENSITIVE_LABELS } from '../../vault/sensitive.js';
import { VaultService } from '../../vault/vault.service.js';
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

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function memoryId(args: Record<string, unknown>): string | null {
  const id = typeof args.id === 'string' ? args.id : '';
  return UUID.test(id) ? id : null;
}

const UNKNOWN_MEMORY_ID = JSON.stringify({
  ok: false,
  reason: 'Itu bukan id catatan. Cari dulu catatannya pakai search_memory.',
});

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

  constructor(
    private readonly memories: MemoriesService,
    private readonly vault: VaultService,
  ) {}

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
      'atau hal yang jelas cuma relevan hari ini.\n' +
      'Kalau pengguna bilang sesuatu itu rahasia, set secret true. Isi yang ' +
      'terdeteksi sensitif akan otomatis masuk brankas walaupun secret false.',
    strict: true,
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['title', 'content', 'kind', 'importance', 'tags', 'secret'],
      properties: {
        title: {
          type: ['string', 'null'],
          description:
            'Judul pendek kalau kind note; null untuk jenis memori lain. ' +
            'Untuk isi rahasia judulnya wajib dan tidak boleh memuat rahasianya ' +
            '— "Rekening BCA", bukan nomornya.',
        },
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
        secret: {
          type: 'boolean',
          description:
            'true kalau pengguna minta ini dirahasiakan atau isinya jelas sensitif',
        },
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
      const kind = typeof args.kind === 'string' ? args.kind : 'fact';
      const title = typeof args.title === 'string' ? args.title.trim() : '';
      const importance =
        typeof args.importance === 'number' ? args.importance : 3;
      const tags = Array.isArray(args.tags) ? args.tags.map(String) : undefined;

      // F07 §4. Two ways into the vault, and the difference matters to the
      // reply rather than to the storage: what the user asked for needs no
      // explanation, what satsy decided by itself needs both a reason and a
      // way out.
      const detected = this.vault.detect(content);
      const asked = args.secret === true;

      if (asked || detected) {
        const memory = await this.vault.create(context.user, {
          // A title that carries the secret would defeat the whole thing: the
          // label stays in the clear so the list can show it. When the model
          // gives none, the kind of thing it is becomes the label.
          title: title || labelFor(detected?.reason) || 'Catatan rahasia',
          content,
          importance: Math.max(importance, 4),
          tags,
        });

        return JSON.stringify({
          ok: true,
          id: memory.id,
          title: memory.summary,
          in_vault: true,
          // False when satsy decided on its own, which is what tells the model
          // it owes the user an explanation and the undo.
          requested_by_user: asked,
          reason: detected?.reason ?? 'asked',
          undo_with: 'set_secret',
        });
      }

      if (kind === 'note') {
        if (!title) {
          return JSON.stringify({
            ok: false,
            reason: 'Catatan perlu judul.',
          });
        }
        const memory = await this.memories.createNote(context.user, {
          title,
          content,
          importance,
          tags,
        });
        return JSON.stringify({
          ok: true,
          id: memory.id,
          title: memory.summary,
          content: memory.content,
          kind: memory.kind,
          merged_with_existing: false,
        });
      }

      const { memory, merged } = await this.memories.save(context.user, {
        content,
        kind: kind as never,
        importance,
        tags,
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
          title: hit.summary,
          content: hit.content,
        })),
      });
    } catch (error) {
      return failed(error, this.logger, 'search_memory');
    }
  }
}

@Injectable()
export class UpdateMemoryTool implements AgentTool {
  private readonly logger = new Logger(UpdateMemoryTool.name);

  constructor(private readonly memories: MemoriesService) {}

  readonly definition: ToolDefinition = {
    type: 'function',
    name: 'update_memory',
    description:
      'Ubah memori atau catatan yang ditemukan lewat search_memory. Hanya isi field ' +
      'yang berubah; field lain diisi null.',
    strict: true,
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['id', 'title', 'content', 'importance', 'tags'],
      properties: {
        id: { type: 'string', description: 'Id dari search_memory' },
        title: { type: ['string', 'null'] },
        content: { type: ['string', 'null'] },
        importance: {
          type: ['integer', 'null'],
          minimum: 1,
          maximum: 5,
        },
        tags: {
          type: ['array', 'null'],
          items: { type: 'string' },
        },
      },
    },
  };

  async run(
    args: Record<string, unknown>,
    context: ToolContext,
  ): Promise<string> {
    const id = memoryId(args);
    if (!id) return UNKNOWN_MEMORY_ID;

    try {
      const memory = await this.memories.updateNote(context.user.id, id, {
        ...(typeof args.title === 'string' && { title: args.title }),
        ...(typeof args.content === 'string' && { content: args.content }),
        ...(typeof args.importance === 'number' && {
          importance: args.importance,
        }),
        ...(Array.isArray(args.tags) && { tags: args.tags.map(String) }),
      });
      return JSON.stringify({
        ok: true,
        id: memory.id,
        title: memory.summary,
        content: memory.content,
        kind: memory.kind,
      });
    } catch (error) {
      return failed(error, this.logger, 'update_memory');
    }
  }
}

@Injectable()
export class DeleteMemoryTool implements AgentTool {
  private readonly logger = new Logger(DeleteMemoryTool.name);

  constructor(private readonly memories: MemoriesService) {}

  readonly definition: ToolDefinition = {
    type: 'function',
    name: 'delete_memory',
    description:
      'Hapus satu memori yang sudah ditemukan lewat search_memory. Kalau ada ' +
      'lebih dari satu hasil yang cocok, tanyakan yang mana.',
    strict: true,
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['id'],
      properties: { id: { type: 'string', description: 'Id catatan' } },
    },
  };

  async run(
    args: Record<string, unknown>,
    context: ToolContext,
  ): Promise<string> {
    const id = memoryId(args);
    if (!id) return UNKNOWN_MEMORY_ID;

    try {
      await this.memories.removeNote(context.user.id, id);
      return JSON.stringify({ ok: true, id });
    } catch (error) {
      return failed(error, this.logger, 'delete_memory');
    }
  }
}

/**
 * The label an automatically vaulted entry gets when the model supplied none.
 * "Nomor rekening" says enough to find it again and gives away nothing.
 */
function labelFor(reason: keyof typeof SENSITIVE_LABELS | undefined): string {
  if (!reason || reason === 'asked') return '';

  const label = SENSITIVE_LABELS[reason];

  return label.charAt(0).toUpperCase() + label.slice(1);
}
