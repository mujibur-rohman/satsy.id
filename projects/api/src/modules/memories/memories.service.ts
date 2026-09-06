import { Injectable, Logger } from '@nestjs/common';
import type {
  Memory,
  MemoryKind,
  User,
} from '../../database/entities/index.js';
import { isProActive } from '../users/plan.js';
import { Embedder } from './embedder.js';
import { MemoriesRepository, type HybridHit } from './memories.repository.js';

/** F06 §4, and it is binding: more context is the most expensive mistake here. */
export const MAX_RETRIEVED = 5;
/** The dashboard shows a page of results, not a prompt's worth. */
export const MAX_SEARCHED = 20;
export const MAX_RETRIEVED_CHARS = 4500;

/** F06 §5: above this, update what is there instead of adding a near-copy. */
const DUPLICATE_SIMILARITY = 0.92;

/** 03 §migrasi & retensi: the free plan keeps memories for 30 days. */
const FREE_PLAN_RETENTION_DAYS = 30;

export interface SaveMemoryRequest {
  content: string;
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
        { content: request.content, importance: request.importance },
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

    const memory = await this.memories.create(user.id, {
      content: request.content,
      kind: request.kind,
      importance: request.importance,
      tags: request.tags ?? [],
      sourceItemId: request.sourceItemId ?? null,
      sourceMessageId: request.sourceMessageId ?? null,
      sourceAttachmentId: request.sourceAttachmentId ?? null,
      expiresAt: this.expiryFor(user),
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

  private expiryFor(user: User): Date | null {
    if (isProActive(user)) {
      return null;
    }

    return new Date(
      Date.now() + FREE_PLAN_RETENTION_DAYS * 24 * 60 * 60 * 1000,
    );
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
