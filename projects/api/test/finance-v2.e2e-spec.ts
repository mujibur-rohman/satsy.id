import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { QueryRunner } from 'typeorm';
import source from '../src/database/data-source.js';
import {
  FinancialBudget,
  FinancialTransaction,
  User,
} from '../src/database/entities/index.js';
import {
  FinanceBudgetRepository,
  FinanceRepository,
} from '../src/modules/finance/finance.repository.js';
import { FinanceService } from '../src/modules/finance/finance.service.js';

describe('finance database integration (rollback-only fixtures)', () => {
  let runner: QueryRunner;
  let service: FinanceService;
  let user: User;
  let other: User;
  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-09-17T05:00:00Z'));
    const url = process.env.DATABASE_URL;
    if (
      !url ||
      !['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname)
    )
      throw new Error('Finance integration tests require a local DATABASE_URL');
    await source.initialize();
    runner = source.createQueryRunner();
    await runner.connect();
    await runner.startTransaction();
    const users = runner.manager.getRepository(User);
    user = await users.save(
      users.create({
        googleSub: `finance-test-${randomUUID()}`,
        email: 'finance-test@example.invalid',
        timezone: 'Asia/Jakarta',
      }),
    );
    other = await users.save(
      users.create({
        googleSub: `finance-test-${randomUUID()}`,
        email: 'finance-other@example.invalid',
        timezone: 'Asia/Jakarta',
      }),
    );
    service = new FinanceService(
      new FinanceRepository(runner.manager.getRepository(FinancialTransaction)),
      new FinanceBudgetRepository(
        runner.manager.getRepository(FinancialBudget),
      ),
    );
    for (let i = 0; i < 131; i++)
      await service.create(user, {
        type: 'expense',
        amountIdr: 1000,
        category: 'makanan',
        merchant: 'Lunch',
        occurredAt: '2026-09-17T05:00:00Z',
      });
    await service.create(other, {
      type: 'expense',
      amountIdr: 999999,
      occurredAt: '2026-09-17T05:00:00Z',
    });
    await service.create(user, {
      type: 'expense',
      amountIdr: 2000,
      occurredAt: '2026-09-01T05:00:00Z',
    });
    await service.create(user, {
      type: 'expense',
      amountIdr: 8000,
      status: 'needs_review',
      occurredAt: '2026-09-17T05:00:00Z',
    });
    await service.createBudget(user, {
      limitIdr: 200000,
      cadence: 'monthly',
    });
  });
  afterAll(async () => {
    if (runner?.isTransactionActive) await runner.rollbackTransaction();
    if (runner) await runner.release();
    if (source.isInitialized) await source.destroy();
    vi.useRealTimers();
  });
  it('exports >100 rows and paginates all matching records without duplicates', async () => {
    const query = {
      from: '2026-09-01T00:00:00Z',
      to: '2026-10-01T00:00:00Z',
      search: 'Lunch',
    };
    const rows: string[] = [];
    let offset: number | null = 0;
    while (offset !== null) {
      const page = await service.list(user.id, { ...query, offset });
      rows.push(...page.items.map((row) => row.id));
      offset = page.nextOffset;
      expect(page.total).toBe(131);
    }
    expect(new Set(rows).size).toBe(131);
    expect((await service.export(user.id, query)).map((row) => row.id)).toEqual(
      rows,
    );
  });
  it('uses full budget periods while weekly summaries exclude review records and other users', async () => {
    const report = await service.summary(
      user.id,
      '2026-09-13T17:00:00Z',
      '2026-09-20T17:00:00Z',
      user.timezone,
    );
    expect(report.expense).toBe(131000);
    expect(report.needsReview).toBe(1);
    expect(report.budgets[0].spentIdr).toBe(133000);
    const next = await service.summary(
      user.id,
      '2026-09-30T17:00:00Z',
      '2026-10-31T17:00:00Z',
      user.timezone,
    );
    expect(next.budgets).toHaveLength(1);
    expect(next.budgets[0]).toMatchObject({
      periodStart: '2026-10-01',
      periodEnd: '2026-10-31',
      spentIdr: 0,
    });
  });
  it('prevents cross-user edits and excludes soft-deleted transactions', async () => {
    const record = await service.create(user, {
      type: 'income',
      amountIdr: 5000,
      occurredAt: '2026-09-17T05:00:00Z',
    });
    await expect(
      service.update(other.id, record.id, { amountIdr: 1 }),
    ).rejects.toThrow();
    await expect(service.remove(other.id, record.id)).rejects.toThrow();
    await service.remove(user.id, record.id);
    const report = await service.summary(
      user.id,
      '2026-09-01T00:00:00Z',
      '2026-10-01T00:00:00Z',
    );
    expect(report.income).toBe(0);
  });
  it('assigns UTC instants on either side of local midnight to the correct day', async () => {
    await service.create(user, {
      type: 'income',
      amountIdr: 111,
      occurredAt: '2026-09-30T16:59:59Z',
    });
    await service.create(user, {
      type: 'income',
      amountIdr: 222,
      occurredAt: '2026-09-30T17:00:00Z',
    });
    const september = await service.summary(
      user.id,
      '2026-09-29T17:00:00Z',
      '2026-09-30T17:00:00Z',
      user.timezone,
    );
    const october = await service.summary(
      user.id,
      '2026-09-30T17:00:00Z',
      '2026-10-01T17:00:00Z',
      user.timezone,
    );
    expect(september.income).toBe(111);
    expect(october.income).toBe(222);
    expect(october.timeline[0]).toMatchObject({
      bucket: '2026-10-01',
      income: 222,
    });
  });
  it('resets active weekly and monthly budgets without deleting past expenses', async () => {
    await service.createBudget(user, { cadence: 'weekly', limitIdr: 150000 });
    let active = await service.budgetsList(user.id);
    expect(active.find((row) => row.cadence === 'weekly')?.spentIdr).toBe(
      131000,
    );
    vi.setSystemTime(new Date('2026-09-20T17:00:00Z'));
    active = await service.budgetsList(user.id);
    expect(active.find((row) => row.cadence === 'weekly')).toMatchObject({
      spentIdr: 0,
      limitIdr: 150000,
      periodStart: '2026-09-21',
    });
    expect(active.find((row) => row.cadence === 'monthly')?.spentIdr).toBe(
      133000,
    );
    vi.setSystemTime(new Date('2026-09-30T17:00:00Z'));
    active = await service.budgetsList(user.id);
    expect(active.find((row) => row.cadence === 'monthly')).toMatchObject({
      spentIdr: 0,
      periodStart: '2026-10-01',
    });
    expect((await service.export(user.id, { search: 'Lunch' })).length).toBe(
      131,
    );
  });
});
