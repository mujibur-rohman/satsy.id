import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { API_ERRORS } from '../../common/copy/api-errors.copy.js';
import type {
  Memory,
  MemoryKind,
  User,
} from '../../database/entities/index.js';
import { noteLimit } from '../users/plan.js';
import { Embedder } from './embedder.js';
import { MemoriesRepository, type HybridHit } from './memories.repository.js';

/** F06 §4, and it is binding: more context is the most expensive mistake here. */
export const MAX_RETRIEVED = 5;
/** The dashboard shows a page of results, not a prompt's worth. */
export const MAX_SEARCHED = 20;
export const MAX_RETRIEVED_CHARS = 4500;

/** F06 §5: above this, update what is there instead of adding a near-copy. */
const DUPLICATE_SIMILARITY = 0.92;


export interface SaveMemoryRequest {
  content: string;
  summary?: string;
  kind: MemoryKind;
  importance: number;
  tags?: string[];
  sourceItemId?: string;
  sourceMessageId?: string;
  /** Set when the memory is what a file said — a receipt, a scanned page. */
  sourceAttachmentId?: string;
}

export interface SaveMemoryResult {
  memory: Memory;
  /** True when an existing near-identical memory was updated instead. */
  merged: boolean;
}

export interface NoteMemoryInput {
  title: string;
  content: string;
  importance?: number;
  tags?: string[];
}

@Injectable()
export class MemoriesService {
  private readonly logger = new Logger(MemoriesService.name);

  constructor(
    private readonly memories: MemoriesRepository,
    private readonly embedder: Embedder,
  ) {}

  get isConfigured(): boolean {
    return this.embedder.isConfigured;
  }

  listNotes(
    userId: string,
    query?: string,
    limit = 50,
    offset = 0,
  ): Promise<[Memory[], number]> {
    return this.memories.listNotes(userId, { query, limit, offset });
  }

  findNote(userId: string, id: string): Promise<Memory> {
    return this.memories.findOneOrFail(userId, { id });
  }

  async createNote(user: User, request: NoteMemoryInput): Promise<Memory> {
    await this.assertNoteQuota(user, 'note');
    const title = this.noteTitle(request.title);
    const content = this.noteContent(request.content);
    const embedding = await this.embedder.embed(`${title}\n${content}`);
    const memory = await this.memories.create(user.id, {
      content,
      summary: title,
      kind: 'note',
      importance: request.importance ?? 3,
      tags: request.tags ?? [],
    });
    await this.memories.setEmbedding(memory.id, embedding);
    return this.findNote(user.id, memory.id);
  }

  async updateNote(
    userId: string,
    id: string,
    request: Partial<NoteMemoryInput>,
  ): Promise<Memory> {
    const current = await this.findNote(userId, id);
    const title =
      request.title === undefined
        ? (current.summary ?? current.content.slice(0, 80))
        : this.noteTitle(request.title);
    const content =
      request.content === undefined
        ? current.content
        : this.noteContent(request.content);
    const embedding =
      request.title !== undefined || request.content !== undefined
        ? await this.embedder.embed(`${title}\n${content}`)
        : null;

    await this.memories.update(
      userId,
      { id },
      {
        ...(request.title !== undefined && { summary: title }),
        ...(request.content !== undefined && { content }),
        ...(request.importance !== undefined && {
          importance: request.importance,
        }),
        ...(request.tags !== undefined && { tags: request.tags }),
      },
    );
    if (embedding) await this.memories.setEmbedding(id, embedding);
    return this.findNote(userId, id);
  }

  async removeNote(userId: string, id: string): Promise<void> {
    await this.findNote(userId, id);
    await this.memories.softDelete(userId, { id });
  }

  async save(
    user: User,
    request: SaveMemoryRequest,
  ): Promise<SaveMemoryResult> {
    const embedding = await this.embedder.embed(request.content);
    const duplicate = await this.memories.findSimilar(
      user.id,
      embedding,
      DUPLICATE_SIMILARITY,
    );

    if (duplicate) {
      // The newer wording wins; the row, its age and its access history stay.
      await this.memories.update(
        user.id,
        { id: duplicate.id },
        {
          content: request.content,
          importance: request.importance,
          ...(request.summary !== undefined && { summary: request.summary }),
        },
      );
      await this.memories.setEmbedding(duplicate.id, embedding);
      this.logger.debug(`Merged into memory ${duplicate.id}`);

      return {
        memory: await this.memories.findOneOrFail(user.id, {
          id: duplicate.id,
        }),
        merged: true,
      };
    }

    // Checked here rather than at the top of `save`: a merge is not a new
    // memory, so someone at their limit can still correct what satsy knows.
    await this.assertNoteQuota(user, request.kind);

    const memory = await this.memories.create(user.id, {
      content: request.content,
      summary: request.summary ?? null,
      kind: request.kind,
      importance: request.importance,
      tags: request.tags ?? [],
      sourceItemId: request.sourceItemId ?? null,
      sourceMessageId: request.sourceMessageId ?? null,
      sourceAttachmentId: request.sourceAttachmentId ?? null,
    });

    await this.memories.setEmbedding(memory.id, embedding);

    return { memory, merged: false };
  }

  /**
   * Returns the chunks worth putting in front of the model, newest-relevant
   * first and cut at the budget. Reading them counts as using them, so the
   * access columns are updated here rather than by the caller.
   */
  async retrieve(
    userId: string,
    query: string,
    limit = MAX_RETRIEVED,
  ): Promise<HybridHit[]> {
    const embedding = await this.embedder.embed(query);
    const hits = await this.memories.searchHybrid(
      userId,
      embedding,
      query,
      limit,
    );
    const kept = withinBudget(hits, MAX_RETRIEVED_CHARS);

    await this.memories.markAccessed(kept.map((hit) => hit.id));

    return kept;
  }

  /**
   * The search behind the dashboard's own page (F10 §5). The same hybrid query
   * the agent uses, without the two things that only make sense in a prompt:
   * the character budget, and the five-result cap.
   *
   * It also does not count as an access. F06 §4 lets often-opened memories
   * drift upward in the ranking, and a list of results is not something the
   * user opened — inflating the counter here would slowly bend the ranking
   * towards whatever happened to match a search.
   */
  async search(
    userId: string,
    query: string,
    limit = MAX_SEARCHED,
  ): Promise<HybridHit[]> {
    if (!query.trim()) return [];

    return this.memories.searchHybrid(
      userId,
      await this.embedder.embed(query),
      query,
      limit,
    );
  }

  /**
   * F06 §2: the plan caps how many notes exist, not how long they live.
   *
   * This inverts the earlier design, where a free account kept unlimited
   * memories for thirty days and then lost them. A product sold as a second
   * memory must not forget — a count can be explained in one sentence, a
   * silent expiry cannot be explained at all.
   *
   * Only deliberate saves are checked. A merge into an existing memory is not
   * a new one and never hits this, which is what lets someone at their limit
   * keep correcting what satsy already knows.
   */
  private async assertNoteQuota(user: User, kind: MemoryKind): Promise<void> {
    if (kind !== 'note' && kind !== 'fact' && kind !== 'preference') return;

    const limit = noteLimit(user);
    if (limit === null) return;

    const saved = await this.memories.countTowardNoteQuota(user.id);
    if (saved >= limit) {
      throw new ForbiddenException(API_ERRORS.noteLimit(limit));
    }
  }

  private noteTitle(value: string): string {
    const title = value.trim();
    if (!title) throw new BadRequestException(API_ERRORS.noteTitleRequired);
    return title.slice(0, 500);
  }

  private noteContent(value: string): string {
    return value.trim().slice(0, 20_000);
  }
}

/**
 * The token budget, enforced on characters. An exact token count would need
 * the tokeniser for whichever model is routed to; the point is a hard ceiling,
 * and a conservative character limit gives that without the dependency.
 */
function withinBudget(hits: HybridHit[], maxChars: number): HybridHit[] {
  const kept: HybridHit[] = [];
  let used = 0;

  for (const hit of hits) {
    const text = hit.summary ?? hit.content;

    if (used + text.length > maxChars && kept.length > 0) {
      break;
    }

    kept.push(hit);
    used += text.length;
  }

  return kept;
}
