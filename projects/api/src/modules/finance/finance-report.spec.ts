import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import {
  buildFinanceReport,
  type ReportSummary,
  type ReportTransaction,
} from './finance-report.js';
import { renderFinanceReportPdf } from './finance-report.pdf.js';

const from = '2026-08-31T17:00:00.000Z';
const to = '2026-09-30T17:00:00.000Z';
const owner = { name: 'Mujay', email: 'mujay@satsy.id' };

function transaction(over: Partial<ReportTransaction> = {}): ReportTransaction {
  return {
    type: 'expense',
    amountIdr: 125_000,
    occurredAt: '2026-09-10T04:00:00.000Z',
    merchant: 'Warteg Bahari',
    description: null,
    category: 'makanan',
    paymentSource: 'GoPay',
    ...over,
  };
}

function summary(over: Partial<ReportSummary> = {}): ReportSummary {
  return {
    from,
    to,
    income: 9_000_000,
    expense: 125_000,
    transactionCount: 2,
    categories: [{ category: 'makanan', amount: 125_000 }],
    sources: [{ source: 'GoPay', income: 0, expense: 125_000, count: 1 }],
    budgets: [
      {
        category: null,
        limitIdr: 100_000,
        spentIdr: 125_000,
        cadence: 'monthly',
        periodStart: '2026-09-01',
        periodEnd: '2026-09-30',
      },
    ],
    timeline: [
      { bucket: '2026-09-07', income: 0, expense: 125_000 },
      { bucket: '2026-09-14', income: 9_000_000, expense: 0 },
    ],
    comparison: { from, to, income: 8_000_000, expense: 250_000 },
    ...over,
  };
}

function report(
  over: {
    transactions?: ReportTransaction[];
    includeTransactions?: boolean;
  } = {},
) {
  return buildFinanceReport({
    owner,
    timezone: 'Asia/Jakarta',
    includeTransactions: over.includeTransactions ?? true,
    transactions: over.transactions ?? [
      transaction(),
      transaction({
        type: 'income',
        amountIdr: 9_000_000,
        category: 'gaji',
        merchant: 'PT Sumber',
      }),
    ],
    summary: summary(),
  });
}

describe('finance report', () => {
  it('derives totals, deltas and highlights from the summary', () => {
    const built = report();
    expect(built.net).toBe(8_875_000);
    expect(built.expenseDelta).toBeCloseTo(-0.5);
    expect(built.savingRate).toBeCloseTo(8_875_000 / 9_000_000);
    expect(built.bucket).toBe('week');
    expect(built.busiest?.bucket).toBe('2026-09-07');
    expect(built.categories[0].share).toBe(1);
    expect(built.topExpenses).toHaveLength(1);
    expect(built.topPayees[0]).toEqual({
      name: 'Warteg Bahari',
      count: 1,
      amount: 125_000,
    });
  });

  it('leaves the delta empty when the previous period had nothing to grow from', () => {
    const built = buildFinanceReport({
      owner,
      timezone: 'Asia/Jakarta',
      includeTransactions: false,
      transactions: [],
      summary: summary({ comparison: { from, to, income: 0, expense: 0 } }),
    });
    expect(built.incomeDelta).toBeNull();
    expect(built.expenseDelta).toBeNull();
  });

  it('renders A4 pages and appends the transaction list on request', async () => {
    const withList = await PDFDocument.load(
      await renderFinanceReportPdf(report()),
    );
    const [page] = withList.getPages();
    expect(Math.round(page.getWidth())).toBe(595);
    expect(Math.round(page.getHeight())).toBe(842);

    const without = await PDFDocument.load(
      await renderFinanceReportPdf(report({ includeTransactions: false })),
    );
    expect(without.getPageCount()).toBeLessThan(withList.getPageCount());
  });

  it('survives text the standard fonts cannot encode', async () => {
    const bytes = await renderFinanceReportPdf(
      report({
        transactions: [
          transaction({
            merchant: 'Warteg 😋 Bahari',
            description: '“spesial”',
          }),
        ],
      }),
    );
    expect(bytes.byteLength).toBeGreaterThan(0);
  });

  it('renders an empty period without throwing', async () => {
    const empty = buildFinanceReport({
      owner,
      timezone: 'Asia/Jakarta',
      includeTransactions: true,
      transactions: [],
      summary: summary({
        income: 0,
        expense: 0,
        transactionCount: 0,
        categories: [],
        sources: [],
        budgets: [],
        timeline: [],
        comparison: { from, to, income: 0, expense: 0 },
      }),
    });
    expect(empty.savingRate).toBeNull();
    expect(
      (
        await PDFDocument.load(await renderFinanceReportPdf(empty))
      ).getPageCount(),
    ).toBeGreaterThan(0);
  });
});
