import { describe, expect, it, vi } from 'vitest';
import type { DataSource, EntityManager } from 'typeorm';
import { inTransaction, transactionManager } from './transaction-context.js';

describe('inTransaction', () => {
  it('joins an outer transaction instead of opening a second connection', async () => {
    const manager = { id: 'outer' } as unknown as EntityManager;
    const source = { transaction: vi.fn(async (work: (m: EntityManager) => Promise<unknown>) => work(manager)) } as unknown as DataSource;

    const inner = await inTransaction(source, async () =>
      inTransaction(source, async (nested) => ({ nested, current: transactionManager() })));

    expect(source.transaction).toHaveBeenCalledOnce();
    expect(inner).toEqual({ nested: manager, current: manager });
  });
});
