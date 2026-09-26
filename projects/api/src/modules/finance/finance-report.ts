import { reportPeriod } from './finance-period.js';

export interface ReportBudget {
  category: string | null;
  limitIdr: number;
  spentIdr?: number;
  cadence: 'daily' | 'weekly' | 'monthly' | null;
  periodStart: string;
  periodEnd: string;
}

export interface ReportTransaction {
  type: 'income' | 'expense';
  amountIdr: number;
  occurredAt: Date | string;
  merchant: string | null;
  description: string | null;
  category: string;
  paymentSource: string | null;
}

export interface ReportSummary {
  from: string;
  to: string;
  income: number;
  expense: number;
  transactionCount: number;
  categories: { category: string; amount: number }[];
  sources: {
    source: string | null;
    income: number;
    expense: number;
    count: number;
  }[];
  budgets: ReportBudget[];
  timeline: { bucket: string; income: number; expense: number }[];
  comparison: { from: string; to: string; income: number; expense: number };
}

export interface FinanceReport {
  owner: { name: string; email: string };
  timezone: string;
  printedAt: Date;
  from: string;
  to: string;
  days: number;
  bucket: 'day' | 'week' | 'month';
  income: number;
  expense: number;
  net: number;
  transactionCount: number;
  incomeDelta: number | null;
  expenseDelta: number | null;
  comparison: { from: string; to: string; income: number; expense: number };
  savingRate: number | null;
  expensePerDay: number;
  busiest: { bucket: string; expense: number } | null;
  categories: { category: string; amount: number; share: number }[];
  sources: ReportSummary['sources'];
  budgets: ReportBudget[];
  timeline: ReportSummary['timeline'];
  topExpenses: ReportTransaction[];
  topPayees: { name: string; count: number; amount: number }[];
  transactions: ReportTransaction[];
  includeTransactions: boolean;
}

/** Everything the PDF shows beyond raw totals is derived here, not in the renderer. */
export function buildFinanceReport(input: {
  owner: { name: string; email: string };
  timezone: string;
  summary: ReportSummary;
  transactions: ReportTransaction[];
  includeTransactions: boolean;
  printedAt?: Date;
}): FinanceReport {
  const { summary } = input;
  const { bucket, days } = reportPeriod(summary.from, summary.to);
  const net = summary.income - summary.expense;
  const expenses = input.transactions.filter((row) => row.type === 'expense');
  const payees = new Map<string, { count: number; amount: number }>();
  for (const row of expenses) {
    const name =
      row.merchant?.trim() || row.description?.trim() || row.category;
    const entry = payees.get(name) ?? { count: 0, amount: 0 };
    entry.count += 1;
    entry.amount += row.amountIdr;
    payees.set(name, entry);
  }

  return {
    owner: input.owner,
    timezone: input.timezone,
    printedAt: input.printedAt ?? new Date(),
    from: summary.from,
    to: summary.to,
    days,
    bucket,
    income: summary.income,
    expense: summary.expense,
    net,
    transactionCount: summary.transactionCount,
    incomeDelta: delta(summary.income, summary.comparison.income),
    expenseDelta: delta(summary.expense, summary.comparison.expense),
    comparison: summary.comparison,
    savingRate: summary.income > 0 ? net / summary.income : null,
    expensePerDay: summary.expense / Math.max(days, 1),
    busiest: summary.timeline.reduce<{
      bucket: string;
      expense: number;
    } | null>(
      (best, row) =>
        row.expense > 0 && (!best || row.expense > best.expense)
          ? { bucket: row.bucket, expense: row.expense }
          : best,
      null,
    ),
    categories: summary.categories.map((row) => ({
      ...row,
      share: summary.expense > 0 ? row.amount / summary.expense : 0,
    })),
    sources: summary.sources,
    budgets: summary.budgets,
    timeline: summary.timeline,
    topExpenses: [...expenses]
      .sort((a, b) => b.amountIdr - a.amountIdr)
      .slice(0, 8),
    topPayees: [...payees.entries()]
      .map(([name, entry]) => ({ name, ...entry }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 6),
    transactions: input.transactions,
    includeTransactions: input.includeTransactions,
  };
}

/** `null` when there is no baseline to grow from — 0 → 100.000 is not "+∞%". */
function delta(current: number, previous: number): number | null {
  return previous > 0 ? (current - previous) / previous : null;
}
