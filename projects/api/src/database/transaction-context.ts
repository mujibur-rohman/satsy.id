import { AsyncLocalStorage } from 'node:async_hooks';
import type { DataSource, EntityManager } from 'typeorm';

interface TransactionContext {
  manager: EntityManager;
  afterCommit: Map<string, () => Promise<void>>;
}

const transactions = new AsyncLocalStorage<TransactionContext>();

export function transactionManager(): EntityManager | undefined {
  return transactions.getStore()?.manager;
}

/** Derived queue writes run only after their database changes are visible. */
export function deferUntilCommit(
  key: string,
  work: () => Promise<void>,
): boolean {
  const context = transactions.getStore();
  if (!context) return false;
  context.afterCommit.set(key, work);
  return true;
}

/** Item/memory mutations and the saved agent reply commit or roll back together. */
export async function inTransaction<T>(
  source: DataSource,
  work: (manager: EntityManager) => Promise<T>,
): Promise<T> {
  // Already inside a transaction (the conversation worker holds the user's row
  // lock while the agent runs): join it. A second connection would wait on
  // that lock forever, e.g. update_preferences changing the user's locale.
  const outer = transactions.getStore();
  if (outer) return work(outer.manager);
  const afterCommit = new Map<string, () => Promise<void>>();
  const result = await source.transaction((manager) =>
    transactions.run({ manager, afterCommit }, () => work(manager)),
  );
  for (const callback of afterCommit.values()) await callback();
  return result;
}
