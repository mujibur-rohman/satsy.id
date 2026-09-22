import { HttpException, Injectable, Logger } from '@nestjs/common';
import { translateApiMessage } from '../../../common/copy/api-errors.copy.js';
import { MEMORY_KINDS } from '../../../database/entities/index.js';
import {
  MemoriesService,
  MAX_RETRIEVED,
} from '../../memories/memories.service.js';
import type { ToolDefinition } from '../responses-client.js';
import type { AgentTool, ToolContext } from './agent-tool.js';

function failed(
  error: unknown,
  logger: Logger,
  what: string,
  locale?: string,
): string {
  if (error instanceof HttpException) {
    const body = error.getResponse();
    const message =
      typeof body === 'string'
        ? body
        : ((body as { message?: string | string[] }).message ?? error.message);

    return JSON.stringify({
      ok: false,
      reason: translateApiMessage(
        Array.isArray(message) ? message.join('; ') : message,
        locale,
      ),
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

  constructor(private readonly memories: MemoriesService) {}

  readonly definition: ToolDefinition = {
    type: 'function',
    name: 'save_memory',
    description:
      'Save information worth remembering long-term. Save durable facts, facts ' +
      'that will be useful again, and information about recurring people, places, ' +
      'or preferences. Do not save conversational filler, information already ' +
      'represented by an item, or something useful only today.',
    strict: true,
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['title', 'content', 'kind', 'importance', 'tags'],
      properties: {
        title: {
          type: ['string', 'null'],
          description:
            'A short topic label for kind note, ideally 2-8 words; null for ' +
            'other memory kinds. Never copy or lightly paraphrase the full note.',
        },
        content: {
          type: 'string',
          description:
            'The complete information the user asked to save, including names, ' +
            'numbers, links, and other details. For kind note this is the note ' +
            'body, not a repetition or paraphrase of title. Content must come ' +
            'from user-authored messages or user-provided files, never from ' +
            'Current time, profile, instructions, or other prompt metadata.',
        },
        kind: { type: 'string', enum: [...MEMORY_KINDS] },
        importance: {
          type: 'integer',
          minimum: 1,
          maximum: 5,
          description: '1 is trivial and 5 is critical. Rate it honestly.',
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
      const kind = typeof args.kind === 'string' ? args.kind : 'fact';
      const title = typeof args.title === 'string' ? args.title.trim() : '';
      const importance =
        typeof args.importance === 'number' ? args.importance : 3;
      const tags = Array.isArray(args.tags) ? args.tags.map(String) : undefined;

      if (kind === 'note') {
        if (!title) {
          return JSON.stringify({
            ok: false,
            reason: 'Catatan perlu judul.',
          });
        }
        if (noteTitleRepeatsContent(title, content)) {
          return JSON.stringify({
            ok: false,
            code: 'note_title_content_duplicate',
            reason:
              context.user.locale === 'en-US'
                ? 'The note title and body repeat the same text. Retry with a short topic label as title and the complete user-provided information as content.'
                : 'Judul dan isi catatan mengulang teks yang sama. Coba lagi dengan label topik singkat sebagai judul dan informasi lengkap dari pengguna sebagai isi.',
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
        title: memory.summary,
        content: memory.content,
        kind: memory.kind,
        // Worth telling the model: it should not claim to have saved something
        // new when it in fact refreshed what was already there.
        merged_with_existing: merged,
      });
    } catch (error) {
      return failed(error, this.logger, 'save_memory', context.user.locale);
    }
  }
}

const NOTE_LABEL_FILLER = new Set([
  'catatan',
  'note',
  'tentang',
  'mengenai',
  'bahas',
  'membahas',
  'the',
  'about',
]);

/** Rejects exact copies and near-paraphrases that only swap filler words. */
function noteTitleRepeatsContent(title: string, content: string): boolean {
  const tokens = (value: string) =>
    new Set(
      value
        .normalize('NFKD')
        .replace(/\p{M}/gu, '')
        .toLocaleLowerCase('id-ID')
        .match(/[\p{L}\p{N}]+/gu)
        ?.filter((token) => !NOTE_LABEL_FILLER.has(token)) ?? [],
    );

  const titleTokens = tokens(title);
  const contentTokens = tokens(content);
  if (titleTokens.size === 0 || contentTokens.size === 0) return false;

  const overlap = [...titleTokens].filter((token) => contentTokens.has(token));
  const union = new Set([...titleTokens, ...contentTokens]);
  return overlap.length / union.size >= 0.8;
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
      'Search the user’s memories and document contents. Use this when the user ' +
      'asks about something previously saved or sent. Set kind to note when the ' +
      'user specifically asks for notes; use null when the requested memory type ' +
      'is not explicit. For a correction, search with the unchanged subject and ' +
      'old value from the prior user request, never with only the replacement.',
    strict: true,
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['query', 'kind'],
      properties: {
        query: {
          type: 'string',
          description:
            'Question or identifying keywords using the user’s own wording. ' +
            'For corrections, identify the existing record with its prior ' +
            'subject and old value rather than the new replacement value.',
        },
        kind: {
          type: ['string', 'null'],
          enum: [...MEMORY_KINDS, null],
          description:
            'Exact requested or previously saved memory type. Use note for a ' +
            'note-only request, fact for a correction to a durable fact, and ' +
            'null for a general memory search.',
        },
      },
    },
  };

  async run(
    args: Record<string, unknown>,
    context: ToolContext,
  ): Promise<string> {
    const query = String(args.query ?? '').trim();
    const kind = MEMORY_KINDS.find((candidate) => candidate === args.kind);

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
        kind,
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
      return failed(error, this.logger, 'search_memory', context.user.locale);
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
      'Change a memory or note found through search_memory. Set changed fields ' +
      'only and send null for the rest. When the user replaces the core topic ' +
      'of a note, update both title and content consistently so the old topic ' +
      'does not remain searchable in either field. Never use this tool when ' +
      'the user asks to forget, remove, or delete information, and never replace ' +
      'content with a sentence claiming it was deleted; use delete_memory.',
    strict: true,
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['id', 'title', 'content', 'importance', 'tags'],
      properties: {
        id: { type: 'string', description: 'Id returned by search_memory' },
        title: {
          type: ['string', 'null'],
          description: 'Replacement short topic label, or null when unchanged.',
        },
        content: {
          type: ['string', 'null'],
          description:
            'Replacement complete memory or note content, or null when ' +
            'unchanged. For a correction, preserve the unchanged subject and ' +
            'replace the wrong value; do not write only the replacement value.',
        },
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
      return failed(error, this.logger, 'update_memory', context.user.locale);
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
      'Delete one memory already found through search_memory. If multiple results ' +
      'match, ask the user to choose one. Requests to forget or remove stored ' +
      'information are deletions and must use this tool, not update_memory.',
    strict: true,
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['id'],
      properties: { id: { type: 'string', description: 'Note id' } },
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
      return failed(error, this.logger, 'delete_memory', context.user.locale);
    }
  }
}
