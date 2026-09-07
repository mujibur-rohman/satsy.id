import type { Repository, SelectQueryBuilder } from 'typeorm';
import { describe, expect, it, vi } from 'vitest';
import type { Memory } from '../../database/entities/index.js';
import { MemoriesRepository } from './memories.repository.js';

/**
 * F07 §9 lists one failure that must never happen: vault content reaching the
 * context of a question that had nothing to do with it. Every other test in
 * this repository is about finding things; this file is about one kind of
 * thing never being found.
 *
 * These assert on the SQL rather than on rows, which is unusual and
 * deliberate. The queries are hand-written strings that no type checker looks
 * inside, the failure they guard against is silent — a leak looks exactly like
 * a good answer — and it would otherwise take a live Postgres to notice that
 * somebody tidied a predicate away.
 */
const captureQueries = () => {
  const queries: string[] = [];
  const repository = {
    query: vi.fn(async (sql: string) => {
      queries.push(sql);

      return [];
    }),
    metadata: { name: 'Memory' },
  } as unknown as Repository<Memory>;

  return { queries, memories: new MemoriesRepository(repository) };
};

const captureConditions = () => {
  const conditions: string[] = [];
  const builder = {
    andWhere: vi.fn((clause: string) => {
      conditions.push(clause);

      return builder;
    }),
    orderBy: vi.fn(() => builder),
    addOrderBy: vi.fn(() => builder),
    take: vi.fn(() => builder),
    skip: vi.fn(() => builder),
    where: vi.fn(() => builder),
    getManyAndCount: vi.fn(async () => [[], 0]),
  } as unknown as SelectQueryBuilder<Memory>;

  const repository = {
    createQueryBuilder: vi.fn(() => builder),
    metadata: { name: 'Memory' },
  } as unknown as Repository<Memory>;

  return { conditions, memories: new MemoriesRepository(repository) };
};

describe('vault isolation', () => {
  it('keeps vault rows out of hybrid search — every branch of it', async () => {
    const { queries, memories } = captureQueries();

    await memories.searchHybrid('user-1', [0.1, 0.2], 'nomor invoice', 5);

    const [sql] = queries;
    // Once per CTE and once on the outer select. Three, not one: this is the
    // query that feeds the model, and a single missed branch is a leak.
    expect(sql.match(/is_vault = false/g)).toHaveLength(3);
  });

  it('keeps vault rows out of the near-duplicate check', async () => {
    const { queries, memories } = captureQueries();

    await memories.findSimilar('user-1', [0.1, 0.2], 0.92);

    expect(queries[0]).toContain('is_vault = false');
  });

  it('keeps vault rows off the notes page', async () => {
    const { conditions, memories } = captureConditions();

    await memories.listNotes('user-1', { limit: 50, offset: 0 });

    expect(conditions).toContain('memory.isVault = false');
    expect(conditions).toContain("memory.kind != 'document_chunk'");
    expect(conditions).toContain('memory.sourceAttachmentId IS NULL');
  });

  it('lists vault rows only where it is meant to', async () => {
    const { conditions, memories } = captureConditions();

    await memories.listVault('user-1', { limit: 50, offset: 0 });

    expect(conditions).toContain('memory.isVault = true');
  });

  /**
   * The vault list is searchable by label, not by secret. If this ever starts
   * touching `content`, the promise that a list can be rendered without
   * decrypting anything has quietly stopped being true.
   */
  it('searches vault entries by title and tags, never by content', async () => {
    const { conditions, memories } = captureConditions();

    await memories.listVault('user-1', {
      query: 'bca',
      limit: 50,
      offset: 0,
    });

    const search = conditions.find((clause) => clause.includes('vaultQuery'));

    expect(search).toBeDefined();
    expect(search).not.toContain('memory.content');
  });
});
