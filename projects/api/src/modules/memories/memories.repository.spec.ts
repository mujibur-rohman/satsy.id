import type { Repository } from 'typeorm';
import type { Memory } from '../../database/entities/index.js';
import { MemoriesRepository } from './memories.repository.js';

describe('MemoriesRepository hybrid search', () => {
  it('filters every candidate source to the AI-selected memory kind', async () => {
    const query = vi.fn().mockResolvedValue([]);
    const repository = new MemoriesRepository({ query } as unknown as Repository<Memory>);

    await repository.searchHybrid('user-1', [0.1, 0.2], 'ide konten', 5, 'note');

    const [sql, parameters] = query.mock.calls[0] as [string, unknown[]];
    expect(sql.match(/\(\$7::text IS NULL OR kind = \$7\)/g)).toHaveLength(2);
    expect(sql).toContain("coalesce(summary, '') || ' ' || content");
    expect(parameters[6]).toBe('note');
  });

  it('keeps a general memory search unfiltered', async () => {
    const query = vi.fn().mockResolvedValue([]);
    const repository = new MemoriesRepository({ query } as unknown as Repository<Memory>);

    await repository.searchHybrid('user-1', [0.1, 0.2], 'Atlas', 5);

    expect(query.mock.calls[0]?.[1]?.[6]).toBeNull();
  });

  it('filters weak vector matches without dropping literal text matches', async () => {
    const query = vi.fn().mockResolvedValue([]);
    const repository = new MemoriesRepository({ query } as unknown as Repository<Memory>);

    await repository.searchHybrid('user-1', [0.1, 0.2], 'invoice 123', 20, undefined, 0.55);

    const [sql, parameters] = query.mock.calls[0] as [string, unknown[]];
    expect(sql).toContain('1 - (embedding <=> $2::vector) >= $8');
    expect(sql).toContain("@@ plainto_tsquery('indonesian', $3)");
    expect(sql).toContain('ORDER BY rank');
    expect(parameters[7]).toBe(0.55);
  });
});
