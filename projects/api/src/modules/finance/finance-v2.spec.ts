import 'reflect-metadata';
import { describe, expect, it, vi } from 'vitest';
import { FinanceService } from './finance.service.js';
import {
  FinanceBudgetRepository,
  FinanceRepository,
} from './finance.repository.js';
import {
  budgetPeriods,
  dayStart,
  fillTimeline,
  validateRange,
} from './finance-period.js';
import type {
  FinancialBudget,
  FinancialTransaction,
  User,
} from '../../database/entities/index.js';
import {
  allowedTools,
  acceptedIntent,
  type Intent,
} from '../agent/semantic-router.js';
import { permitsCall, decodeResult } from '../agent/turn-evidence.js';
import {
  CreateFinancialTransactionTool,
  UpdateFinancialTransactionTool,
} from '../agent/tools/finance-tools.js';
import type { AttachmentsRepository } from '../attachments/attachments.repository.js';
import type { FoldersService } from '../attachments/folders.service.js';

const owner = { id: 'owner', timezone: 'Asia/Jakarta' } as User;
const budget = {
  id: 'budget',
  userId: owner.id,
  periodStart: '2026-09-01',
  periodEnd: '2026-09-30',
  periodTimezone: owner.timezone,
  category: null,
  limitIdr: 1000000,
  active: true,
  repeatMonthly: false,
} as FinancialBudget;
const transaction = {
  id: 'transaction',
  userId: owner.id,
  type: 'expense',
  amountIdr: 35000,
  occurredAt: new Date('2026-09-17T05:00:00Z'),
  occurredTimezone: owner.timezone,
  category: 'makanan',
  merchant: 'Lunch',
  status: 'confirmed',
  createdAt: new Date('2026-09-17T05:00:00Z'),
} as FinancialTransaction;
const input = {
  type: 'expense' as const,
  amountIdr: 35000,
  occurredAt: '2026-09-17T05:00:00Z',
};

function setup() {
  const transactions = {
    findAndCount: vi.fn().mockResolvedValue([[transaction], 131]),
    find: vi.fn().mockResolvedValue(
      Array.from({ length: 131 }, (_, i) => ({
        ...transaction,
        id: `tx-${i}`,
      })),
    ),
    findOneOrFail: vi.fn().mockResolvedValue({ ...transaction }),
    saveOwned: vi.fn().mockImplementation(async (_owner, row) => row),
    create: vi.fn().mockImplementation(async (userId, row) => ({
      id: transaction.id,
      userId,
      ...row,
    })),
    summary: vi.fn().mockResolvedValue({
      income: 0,
      expense: 35000,
      categories: [],
      sources: [{ source: 'GoPay', income: 0, expense: 35000, count: 1 }],
      transactionCount: 1,
    }),
    timeline: vi.fn().mockResolvedValue([]),
    budgetSpent: vi.fn().mockResolvedValue(125000),
    budgetSpentByDay: vi.fn().mockResolvedValue(new Map()),
  };
  const budgets = {
    find: vi.fn().mockResolvedValue([budget]),
    create: vi.fn().mockImplementation(async (userId, row) => ({
      id: budget.id,
      userId,
      ...row,
    })),
    findOneOrFail: vi.fn().mockResolvedValue({ ...budget }),
    saveOwned: vi.fn().mockImplementation(async (_owner, row) => row),
  };
  const attachments = {
    forMessage: vi.fn().mockResolvedValue([]),
    update: vi.fn().mockResolvedValue(undefined),
  };
  const folders = {
    systemFolderId: vi.fn().mockResolvedValue('finance-folder'),
  };
  return {
    transactions,
    budgets,
    attachments,
    folders,
    service: new FinanceService(
      transactions as unknown as FinanceRepository,
      budgets as unknown as FinanceBudgetRepository,
      attachments as unknown as AttachmentsRepository,
      folders as unknown as FoldersService,
    ),
  };
}

describe('finance accuracy', () => {
  it('converts a local boundary and a DST boundary independently', () => {
    expect(dayStart('2026-09-01', owner.timezone)).toBe(
      '2026-08-31T17:00:00.000Z',
    );
    expect(
      Date.parse(dayStart('2026-03-09', 'America/New_York')) -
        Date.parse(dayStart('2026-03-08', 'America/New_York')),
    ).toBe(23 * 3600000);
  });
  it('includes a full-month budget in a weekly report and excludes touching boundaries', () => {
    expect(
      budgetPeriods(budget, '2026-09-13T17:00:00Z', '2026-09-20T17:00:00Z'),
    ).toEqual([{ start: '2026-09-01', end: '2026-09-30' }]);
    expect(
      budgetPeriods(budget, '2026-08-01T00:00:00Z', '2026-08-31T17:00:00Z'),
    ).toEqual([]);
  });
  it('repeats calendar budgets across leap years without generating past occurrences', () => {
    const recurring = {
      ...budget,
      repeatMonthly: true,
      periodStart: '2028-01-01',
      periodEnd: '2028-01-31',
    };
    expect(
      budgetPeriods(recurring, '2027-12-01T00:00:00Z', '2028-03-01T00:00:00Z'),
    ).toEqual([
      { start: '2028-01-01', end: '2028-01-31' },
      { start: '2028-02-01', end: '2028-02-29' },
      { start: '2028-03-01', end: '2028-03-31' },
    ]);
  });
  it('fills quiet days with zero instead of connecting unrelated nonzero days', () => {
    expect(
      fillTimeline(
        [{ bucket: '2026-09-02', income: 10, expense: 0 }],
        '2026-08-31T17:00:00Z',
        '2026-09-03T17:00:00Z',
        owner.timezone,
        'day',
      ),
    ).toEqual([
      { bucket: '2026-09-01', income: 0, expense: 0 },
      { bucket: '2026-09-02', income: 10, expense: 0 },
      { bucket: '2026-09-03', income: 0, expense: 0 },
    ]);
  });
  it.each([
    ['invalid', '2026-09-01'],
    ['2026-09-01', '2026-09-01'],
    ['2026-09-02', '2026-09-01'],
    ['2000-01-01', '2026-09-01'],
  ])('rejects invalid range %s to %s', (from, to) =>
    expect(() => validateRange(from, to)).toThrow(),
  );
  it('uses each budget full period even when the report is one week', async () => {
    const { service, transactions } = setup();
    const summary = await service.summary(
      owner.id,
      '2026-09-13T17:00:00Z',
      '2026-09-20T17:00:00Z',
      owner.timezone,
    );
    expect(transactions.budgetSpent).toHaveBeenCalledWith(
      owner.id,
      '2026-09-01',
      '2026-10-01',
      owner.timezone,
      null,
    );
    expect(summary.budgets[0].spentIdr).toBe(125000);
    expect(summary.expense).toBe(35000);
    expect(summary.sources).toEqual([{ source: 'GoPay', income: 0, expense: 35000, count: 1 }]);
  });
  it('finds the largest individual expense within the requested time range', async () => {
    const { service, transactions } = setup();
    transactions.find.mockResolvedValueOnce([{ ...transaction, amountIdr: 1250500, merchant: 'Laptop' }]);
    const result = await service.largestExpense(
      owner.id, '2026-09-20T17:00:00.000Z', '2026-09-27T17:00:00.000Z',
    );
    expect(result).toMatchObject({ amountIdr: 1250500, merchant: 'Laptop' });
    expect(transactions.find).toHaveBeenCalledWith(owner.id, expect.objectContaining({
      where: expect.objectContaining({ type: 'expense' }),
      order: { amountIdr: 'DESC', occurredAt: 'DESC', id: 'DESC' },
      take: 1,
    }));
  });
  it('groups daily budget spending by local date for a report', async () => {
    const { service, transactions, budgets } = setup();
    budgets.find.mockResolvedValue([{ ...budget, cadence: 'daily', periodStart: '2026-09-20', periodEnd: '2026-09-20' }]);
    transactions.budgetSpentByDay.mockResolvedValue(new Map([
      ['2026-09-20', 12000],
      ['2026-09-21', 45000],
    ]));
    const summary = await service.summary(
      owner.id,
      dayStart('2026-09-20', owner.timezone),
      dayStart('2026-09-23', owner.timezone),
      owner.timezone,
    );
    expect(transactions.budgetSpentByDay).toHaveBeenCalledWith(
      owner.id, '2026-09-20', '2026-09-23', owner.timezone, null,
    );
    expect(transactions.budgetSpent).not.toHaveBeenCalled();
    expect(summary.budgets.map(({ periodStart, spentIdr }) => ({ periodStart, spentIdr }))).toEqual([
      { periodStart: '2026-09-20', spentIdr: 12000 },
      { periodStart: '2026-09-21', spentIdr: 45000 },
      { periodStart: '2026-09-22', spentIdr: 0 },
    ]);
  });
  it('paginates listing but exports all matches using the same filters', async () => {
    const { service, transactions } = setup();
    const query = {
      search: 'Lunch',
      from: '2026-09-01T00:00:00Z',
      to: '2026-10-01T00:00:00Z',
      offset: 30,
    };
    const page = await service.list(owner.id, query);
    const exported = await service.export(owner.id, query);
    expect(page).toMatchObject({ total: 131, offset: 30, nextOffset: 31 });
    expect(exported).toHaveLength(131);
    const options = transactions.findAndCount.mock.calls[0][1];
    expect(options.skip).toBe(30);
    expect(options.take).toBe(30);
    expect(transactions.find.mock.calls[0]).toEqual([
      owner.id,
      {
        where: options.where,
        order: options.order,
        relations: { sourceAttachment: true },
      },
    ]);
  });
  it('automatically confirms new transactions and does not invent confidence', async () => {
    const { service, transactions } = setup();
    await service.create(owner, input);
    expect(transactions.create.mock.calls[0][1].status).toBe('confirmed');
    expect(transactions.create.mock.calls[0][1].confidence).toBeNull();
  });
  it('updates the original transaction and clears optional fields', async () => {
    const { service, transactions } = setup();
    const result = await service.update(owner.id, transaction.id, {
      amountIdr: 30000,
      merchant: '',
    });
    expect(result).toMatchObject({
      id: transaction.id,
      amountIdr: 30000,
      merchant: null,
    });
    expect(transactions.create).not.toHaveBeenCalled();
    expect(transactions.findOneOrFail).toHaveBeenCalledWith(
      owner.id,
      { id: transaction.id },
      { relations: { sourceAttachment: true } },
    );
  });
  it.each([
    { amountIdr: -1 },
    { amountIdr: 1.5 },
    { amountIdr: 2147483648 },
    { amountIdr: null },
    { status: null },
    { status: 'needs_review' },
    { occurredAt: '2026-09-17' },
    { occurredAt: 'bad' },
    { userId: 'other' },
    { sourceMessageId: 'forged' },
  ])('rejects invalid or identity-changing patches %j', async (patch) => {
    const { service, transactions } = setup();
    await expect(
      service.update(owner.id, transaction.id, patch as never),
    ).rejects.toThrow();
    expect(transactions.saveOwned).not.toHaveBeenCalled();
  });
  it('rejects custom date ranges and unsupported budget cycles', () => {
    const { service } = setup();
    expect(() =>
      service.createBudget(owner, {
        periodStart: '2026-09-02',
        periodEnd: '2026-09-30',
        limitIdr: 1000,
        cadence: 'yearly',
      } as never),
    ).toThrow();
  });
  it('derives daily periods and resets at local midnight', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      const { service, transactions, budgets } = setup();
      vi.setSystemTime(new Date('2026-09-20T16:59:59Z'));
      const created = await service.createBudget(owner, {
        limitIdr: 50000,
        cadence: 'daily',
      });
      expect(created).toMatchObject({
        periodStart: '2026-09-20',
        periodEnd: '2026-09-20',
        cadence: 'daily',
      });
      budgets.find.mockResolvedValue([{ ...budget, ...created, userId: owner.id }]);
      await service.budgetsList(owner.id);
      expect(transactions.budgetSpent).toHaveBeenLastCalledWith(
        owner.id, '2026-09-20', '2026-09-21', owner.timezone, null,
      );
      vi.setSystemTime(new Date('2026-09-20T17:00:00Z'));
      transactions.budgetSpent.mockResolvedValue(0);
      const next = await service.budgetsList(owner.id);
      expect(next[0]).toMatchObject({
        periodStart: '2026-09-21', periodEnd: '2026-09-21', spentIdr: 0,
      });
      expect(transactions.budgetSpent).toHaveBeenLastCalledWith(
        owner.id, '2026-09-21', '2026-09-22', owner.timezone, null,
      );
      expect(budgetPeriods({ ...budget, cadence: 'daily', periodStart: '2026-09-20' },
        dayStart('2026-09-20', owner.timezone), dayStart('2026-09-22', owner.timezone),
      )).toEqual([
        { start: '2026-09-20', end: '2026-09-20' },
        { start: '2026-09-21', end: '2026-09-21' },
      ]);
    } finally {
      vi.useRealTimers();
    }
  });
  it('derives the weekly period in account timezone and resets at Monday midnight', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      const { service, transactions, budgets } = setup();
      vi.setSystemTime(new Date('2026-09-20T16:59:59Z'));
      const created = await service.createBudget(owner, {
        limitIdr: 200000,
        cadence: 'weekly',
      });
      expect(created).toMatchObject({
        periodStart: '2026-09-14',
        periodEnd: '2026-09-20',
        cadence: 'weekly',
      });
      budgets.find.mockResolvedValue([
        { ...budget, ...created, userId: owner.id },
      ]);
      await service.budgetsList(owner.id);
      expect(transactions.budgetSpent).toHaveBeenLastCalledWith(
        owner.id,
        '2026-09-14',
        '2026-09-21',
        owner.timezone,
        null,
      );
      vi.setSystemTime(new Date('2026-09-20T17:00:00Z'));
      transactions.budgetSpent.mockResolvedValue(0);
      const next = await service.budgetsList(owner.id);
      expect(next[0]).toMatchObject({
        periodStart: '2026-09-21',
        periodEnd: '2026-09-27',
        spentIdr: 0,
        limitIdr: 200000,
      });
      expect(transactions.budgetSpent).toHaveBeenLastCalledWith(
        owner.id,
        '2026-09-21',
        '2026-09-28',
        owner.timezone,
        null,
      );
      expect(transactions.saveOwned).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});

const financeIntent = (
  operation: 'read' | 'create' | 'update' | 'delete',
): Intent =>
  acceptedIntent({
    scope: 'in_scope',
    confidence: 0.99,
    actions: [
      { entity: 'finance', operation, explicitMutation: operation !== 'read' },
    ],
    needsClarification: false,
    conversation: 'none',
    effort: 'simple',
    needsMemory: false,
    hasOutOfScopePart: false,
    allResults: false,
    readMode: operation === 'read' ? 'list' : 'none',
    requestedLimit: null,
    dueAfter: null,
    dueBefore: null,
    timePreset: 'none',
    mutationDatePreset: 'none',
  });

describe('finance chat authorization', () => {
  it('exposes capture only for authorized finance create', () => {
    expect(
      allowedTools(financeIntent('create')).has('create_financial_transaction'),
    ).toBe(true);
    expect(
      allowedTools(financeIntent('read')).has('create_financial_transaction'),
    ).toBe(false);
  });
  it('requires a fresh finance lookup before update, not a memory with the same ID', () => {
    const intent = financeIntent('update');
    expect(
      permitsCall(intent, 'update_financial_transaction', { id: 'tx' }, []),
    ).toBe(false);
    expect(
      permitsCall(intent, 'update_financial_transaction', { id: 'tx' }, [
        {
          name: 'search_memory',
          args: {},
          result: { ok: true, memories: [{ id: 'tx' }] },
        },
      ]),
    ).toBe(false);
    expect(
      permitsCall(intent, 'update_financial_transaction', { id: 'tx' }, [
        {
          name: 'search_financial_transactions',
          args: {},
          result: { ok: true, transactions: [{ id: 'tx' }] },
        },
      ]),
    ).toBe(true);
  });
  it('returns structured capture evidence and pins provenance to trusted context', async () => {
    const { service, transactions } = setup();
    const tool = new CreateFinancialTransactionTool(service);
    const result = decodeResult(
      await tool.run(
        {
          type: 'expense',
          amount_idr: 35000,
          occurred_at: input.occurredAt,
          merchant: 'Lunch',
        },
        { user: owner, now: new Date(), messageId: 'trusted-message' },
      ),
    );
    expect(result).toMatchObject({
      ok: true,
      amountIdr: 35000,
      title: 'Lunch',
    });
    expect(transactions.create.mock.calls[0][1].sourceMessageId).toBe(
      'trusted-message',
    );
  });
  it('links supported message media and files it in Finance', async () => {
    const { service, transactions, attachments, folders } = setup();
    attachments.forMessage.mockResolvedValue([
      {
        id: 'receipt',
        userId: owner.id,
        filename: 'struk.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: '1200',
        storageKey: 'attachments/owner/receipt.jpg',
        folderId: 'image-folder',
      },
    ]);

    const created = await service.create(owner, input, 'message-with-receipt');

    expect(folders.systemFolderId).toHaveBeenCalledWith(owner.id, 'finance');
    expect(attachments.update).toHaveBeenCalledWith(
      owner.id,
      { id: 'receipt' },
      { folderId: 'finance-folder' },
    );
    expect(transactions.create.mock.calls[0][1].sourceAttachmentId).toBe(
      'receipt',
    );
    expect(created.attachment).toMatchObject({
      id: 'receipt',
      kind: 'image',
      sizeBytes: 1200,
    });
  });
  it('does not overwrite fields left null in a chat correction', async () => {
    const { service } = setup();
    const tool = new UpdateFinancialTransactionTool(service);
    const result = decodeResult(
      await tool.run(
        { id: transaction.id, amount_idr: 30000, merchant: null },
        { user: owner, now: new Date() },
      ),
    );
    expect(result).toMatchObject({
      id: transaction.id,
      merchant: 'Lunch',
      amountIdr: 30000,
    });
    expect(decodeResult(await tool.run(
      { id: transaction.id, occurred_at: '2099-01-01T12:00:00Z' },
      { user: owner, now: new Date('2026-09-26T14:00:00Z') },
    )).ok).toBe(false);
  });
});
