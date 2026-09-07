import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Memory } from '../../database/entities/index.js';
import { ScopedRepository } from '../../database/scoped.repository.js';
import { toVectorLiteral } from './embedder.js';

/**
 * Reciprocal Rank Fusion. 60 is the constant the original paper uses; it is
 * large enough that the difference between rank 1 and rank 2 does not swamp
 * the contribution of the other list.
 */
const RRF_K = 60;

/** Each list contributes its top 20 before fusion (F06 §4). */
const CANDIDATES_PER_LIST = 20;

export interface HybridHit {
  id: string;
  content: string;
  summary: string | null;
  kind: string;
  importance: number;
  tags: string[];
  /** Set when the memory is what a file said (F06 §6). */
  sourceAttachmentId: string | null;
  sourceItemId: string | null;
  createdAt: Date;
  score: number;
}

export interface SimilarHit {
  id: string;
  content: string;
  similarity: number;
}

export interface ListNotesOptions {
  query?: string;
  limit: number;
  offset: number;
}

@Injectable()
export class MemoriesRepository extends ScopedRepository<Memory> {
  constructor(@InjectRepository(Memory) repository: Repository<Memory>) {
    super(repository);
  }

  protected override get resourceLabel(): string {
    return 'Memori';
  }

  listNotes(
    userId: string,
    options: ListNotesOptions,
  ): Promise<[Memory[], number]> {
    const builder = this.scopedQueryBuilder(userId, 'memory')
      .andWhere('memory.deletedAt IS NULL')
      .andWhere('memory.isVault = false')
      // File chunks are a search index, not standalone user notes.
      .andWhere("memory.kind != 'document_chunk'")
      .andWhere('memory.sourceAttachmentId IS NULL')
      .andWhere('(memory.expiresAt IS NULL OR memory.expiresAt > now())')
      .orderBy('memory.updatedAt', 'DESC')
      .addOrderBy('memory.id', 'ASC')
      .take(options.limit)
      .skip(options.offset);

    if (options.query) {
      builder.andWhere(
        '(memory.summary ILIKE :noteQuery OR memory.content ILIKE :noteQuery)',
        { noteQuery: `%${options.query}%` },
      );
    }

    return builder.getManyAndCount();
  }

  /**
   * The vault list of F07 §8: titles, never content.
   *
   * The query can only touch `summary` and `tags`, which are the two things
   * about a vault entry that stay in the clear. There is nothing to search in
   * `content` — the constraint in the migration keeps it empty — and that is
   * the honest shape of the promise: satsy can tell you what is in the vault
   * without opening any of it.
   */
  listVault(
    userId: string,
    options: ListNotesOptions,
  ): Promise<[Memory[], number]> {
    const builder = this.scopedQueryBuilder(userId, 'memory')
      .andWhere('memory.deletedAt IS NULL')
      .andWhere('memory.isVault = true')
      .orderBy('memory.updatedAt', 'DESC')
      .addOrderBy('memory.id', 'ASC')
      .take(options.limit)
      .skip(options.offset);

    if (options.query) {
      builder.andWhere(
        "(memory.summary ILIKE :vaultQuery OR array_to_string(memory.tags, ' ') ILIKE :vaultQuery)",
        { vaultQuery: `%${options.query}%` },
      );
    }

    return builder.getManyAndCount();
  }

  /** One vault entry, ciphertext included. Only the vault service may call it. */
  findVaultEntry(userId: string, id: string): Promise<Memory | null> {
    return this.findOne(userId, { id, isVault: true } as never);
  }

  /**
   * Vector search and full text, fused.
   *
   * Both halves are needed and neither is enough: vector search alone misses a
   * literal key like an invoice number, full text alone misses a paraphrase
   * (F06 §4). The score is then adjusted three ways — by how important the
   * memory was marked, by how old it is, and by how often it has been opened.
   */
  async searchHybrid(
    userId: string,
    embedding: number[],
    query: string,
    limit: number,
  ): Promise<HybridHit[]> {
    return this.repository.query<HybridHit[]>(
      `
      WITH by_vector AS (
        SELECT id, ROW_NUMBER() OVER (ORDER BY embedding <=> $2::vector) AS rank
          FROM memories
         WHERE user_id = $1
           AND deleted_at IS NULL
           AND is_vault = false
           AND embedding IS NOT NULL
           AND (expires_at IS NULL OR expires_at > now())
         ORDER BY embedding <=> $2::vector
         LIMIT $4
      ),
      by_text AS (
        SELECT id,
               ROW_NUMBER() OVER (
                 ORDER BY ts_rank(to_tsvector('indonesian', content),
                                  plainto_tsquery('indonesian', $3)) DESC
               ) AS rank
          FROM memories
         WHERE user_id = $1
           AND deleted_at IS NULL
           AND is_vault = false
           AND (expires_at IS NULL OR expires_at > now())
           AND to_tsvector('indonesian', content) @@ plainto_tsquery('indonesian', $3)
         LIMIT $4
      )
      SELECT m.id,
             m.content,
             m.summary,
             m.kind,
             m.importance,
             m.tags,
             m.source_attachment_id AS "sourceAttachmentId",
             m.source_item_id AS "sourceItemId",
             m.created_at AS "createdAt",
             (
               (COALESCE(1.0 / ($6 + v.rank), 0) + COALESCE(1.0 / ($6 + t.rank), 0))
               -- importance 1..5 becomes a 0.9x..1.3x weight
               * (0.85 + 0.09 * m.importance)
               -- age nudges results down without burying them: a year old is
               -- still worth about 0.87 of a fresh one
               * (0.85 + 0.15 * exp(-EXTRACT(EPOCH FROM (now() - m.created_at)) / 15552000))
               -- what gets opened stays near the top, capped at +20%
               * (1 + LEAST(m.access_count, 10) * 0.02)
             ) AS score
        FROM memories m
        LEFT JOIN by_vector v ON v.id = m.id
        LEFT JOIN by_text  t ON t.id = m.id
       -- Said three times in one query on purpose. F07 §9 puts "vault content
       -- reached a routine prompt" among the failures that must never happen,
       -- and the cost of repeating the predicate is nothing next to the cost of
       -- one refactor dropping it from the only place it appeared.
       WHERE m.is_vault = false
         AND (v.id IS NOT NULL OR t.id IS NOT NULL)
       ORDER BY score DESC
       LIMIT $5
      `,
      [
        userId,
        toVectorLiteral(embedding),
        query,
        CANDIDATES_PER_LIST,
        limit,
        RRF_K,
      ],
    );
  }

  /**
   * F06 §5: before saving, look for something close enough that a new row
   * would be a duplicate. Left unchecked, an eager model fills memory with
   * near-identical scraps that then crowd out real answers.
   */
  async findSimilar(
    userId: string,
    embedding: number[],
    threshold: number,
  ): Promise<SimilarHit | null> {
    const [hit] = await this.repository.query<SimilarHit[]>(
      `
      SELECT id, content, 1 - (embedding <=> $2::vector) AS similarity
        FROM memories
       WHERE user_id = $1
         AND deleted_at IS NULL
         AND is_vault = false
         AND embedding IS NOT NULL
         AND 1 - (embedding <=> $2::vector) >= $3
       ORDER BY embedding <=> $2::vector
       LIMIT 1
      `,
      [userId, toVectorLiteral(embedding), threshold],
    );

    return hit ?? null;
  }

  /** Retrieval is itself a signal: what gets read stays relevant. */
  async markAccessed(ids: string[]): Promise<void> {
    if (ids.length === 0) {
      return;
    }

    await this.repository.query(
      `UPDATE memories SET last_accessed_at = now(), access_count = access_count + 1 WHERE id = ANY($1)`,
      [ids],
    );
  }

  /** Written straight through, because TypeORM cannot bind a vector column. */
  async setEmbedding(id: string, embedding: number[]): Promise<void> {
    await this.repository.query(
      `UPDATE memories SET embedding = $2::vector WHERE id = $1`,
      [id, toVectorLiteral(embedding)],
    );
  }
}
