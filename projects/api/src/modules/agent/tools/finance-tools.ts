import { Injectable } from '@nestjs/common';
import { FINANCIAL_TYPES } from '../../../database/entities/index.js';
import { FinanceService } from '../../finance/finance.service.js';
import { addDay, budgetCycle, dayStart, localDay } from '../../finance/finance-period.js';
import { CreateTransactionDto } from '../../finance/dto/create-transaction.dto.js';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import type { ToolDefinition } from '../responses-client.js';
import type { AgentTool, ToolContext } from './agent-tool.js';

@Injectable()
export class CreateFinancialTransactionTool implements AgentTool {
  constructor(private readonly finance: FinanceService) {}
  readonly definition: ToolDefinition = {
    type: 'function',
    name: 'create_financial_transaction',
    strict: true,
    description:
      'Record one explicitly requested personal income or expense. Ask for a missing amount or type; never invent it. Resolve relative times in the user timezone: at 00:14, tadi pagi means yesterday morning, never a future morning. Do not record transfers or wallet top-ups between own accounts as expenses. Transactions are recorded immediately and included in reports. Not for hypothetical purchases or financial advice.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: [
        'type',
        'amount_idr',
        'occurred_at',
        'merchant',
        'description',
        'category',
        'payment_source',
      ],
      properties: {
        type: { type: 'string', enum: FINANCIAL_TYPES },
        amount_idr: { type: 'integer', minimum: 1 },
        occurred_at: {
          type: 'string',
          description: 'ISO date-time in the user timezone',
        },
        merchant: { type: ['string', 'null'] },
        description: { type: ['string', 'null'] },
        category: { type: ['string', 'null'] },
        payment_source: { type: ['string', 'null'] },
      },
    },
  };
  async run(
    args: Record<string, unknown>,
    context: ToolContext,
  ): Promise<string> {
    const amount = Number(args.amount_idr);
    if (
      !Number.isInteger(amount) ||
      amount < 1 ||
      !(FINANCIAL_TYPES as readonly string[]).includes(String(args.type))
    )
      return JSON.stringify({
        ok: false,
        reason: 'Invalid transaction amount or type.',
      });
    if (!Number.isFinite(Date.parse(String(args.occurred_at))) || Date.parse(String(args.occurred_at)) > context.now.getTime())
      return JSON.stringify({ ok: false, reason: 'Waktu transaksi tidak valid atau masih di masa depan.' });
    const transaction = await this.finance.create(
      context.user,
      {
        type: String(args.type) as 'income' | 'expense',
        amountIdr: amount,
        occurredAt: String(args.occurred_at),
        merchant: nullable(args.merchant),
        description: nullable(args.description),
        category: nullable(args.category),
        paymentSource: nullable(args.payment_source),
      },
      context.messageId,
    );
    return JSON.stringify({
      ok: true,
      ...transaction,
      title:
        transaction.merchant || transaction.description || transaction.category,
    });
  }
}

@Injectable()
export class SearchFinancialTransactionsTool implements AgentTool {
  constructor(private readonly finance: FinanceService) {}
  readonly definition: ToolDefinition = {
    type: 'function',
    name: 'search_financial_transactions',
    strict: true,
    description:
      'Find personal transactions before correcting or deleting them. Returns newest first, IDs and pagination. Do not infer which transaction the user means if several match.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['search', 'from', 'to', 'offset'],
      properties: {
        search: { type: ['string', 'null'] },
        from: {
          type: ['string', 'null'],
          description: 'Inclusive ISO instant',
        },
        to: { type: ['string', 'null'], description: 'Exclusive ISO instant' },
        offset: { type: 'integer', minimum: 0 },
      },
    },
  };
  async run(args: Record<string, unknown>, context: ToolContext) {
    const page = await this.finance.list(context.user.id, {
      search: nullable(args.search),
      from: nullable(args.from),
      to: nullable(args.to),
      offset: Number(args.offset),
      limit: 30,
    });
    return JSON.stringify({
      ok: true,
      total: page.total,
      next_offset: page.nextOffset,
      transactions: page.items.map((row) => ({
        ...row,
        title: row.merchant || row.description || row.category,
      })),
    });
  }
}

@Injectable()
export class SearchFinancialTransactionsByTimeTool implements AgentTool {
  constructor(private readonly finance: FinanceService) {}
  readonly definition: ToolDefinition = {
    type: 'function', name: 'search_financial_transactions_by_time', strict: true,
    description: 'Find transactions in the user timezone, optionally during morning (05–12), midday (12–15), afternoon (15–18), or night (18–24). Use day=most_recent for tadi pagi/siang/sore/malam: at 00:14, tadi pagi means yesterday morning. Use day=today for explicit hari ini. Returns IDs for corrections and deletion.',
    parameters: { type: 'object', additionalProperties: false, required: ['day', 'part', 'offset'], properties: {
      day: { type: 'string', enum: ['today', 'yesterday', 'most_recent'] },
      part: { type: 'string', enum: ['all', 'morning', 'midday', 'afternoon', 'night'] },
      offset: { type: 'integer', minimum: 0 },
    } },
  };
  async run(args: Record<string, unknown>, context: ToolContext) {
    const today = localDay(context.now, context.user.timezone);
    const hours: Record<string, [number, number]> = {
      all: [0, 24], morning: [5, 12], midday: [12, 15], afternoon: [15, 18], night: [18, 24],
    };
    const part = hours[String(args.part)];
    if (!part || !['today', 'yesterday', 'most_recent'].includes(String(args.day)) || !Number.isInteger(args.offset) || Number(args.offset) < 0)
      return JSON.stringify({ ok: false, reason: 'Rentang waktu tidak valid.' });
    const localHour = Number(new Intl.DateTimeFormat('en-GB', {
      timeZone: context.user.timezone, hour: '2-digit', hourCycle: 'h23',
    }).format(context.now));
    const previous = args.day === 'yesterday' || (args.day === 'most_recent' && args.part !== 'all' && localHour < part[0]);
    const day = previous ? addDay(today, -1) : today;
    const start = Date.parse(dayStart(day, context.user.timezone));
    const next = Date.parse(dayStart(addDay(day), context.user.timezone));
    const from = new Date(start + part[0] * 3600000).toISOString();
    const to = new Date(part[1] === 24 ? next : start + part[1] * 3600000).toISOString();
    const page = await this.finance.list(context.user.id, { from, to, offset: Number(args.offset), limit: 30 });
    return JSON.stringify({ ok: true, day, part: args.part, from, to, total: page.total,
      next_offset: page.nextOffset, transactions: page.items.map((row) => ({
        ...row, title: row.merchant || row.description || row.category,
      })) });
  }
}

@Injectable()
export class UpdateFinancialTransactionTool implements AgentTool {
  constructor(private readonly finance: FinanceService) {}
  readonly definition: ToolDefinition = {
    type: 'function',
    name: 'update_financial_transaction',
    strict: true,
    description:
      'Correct an existing transaction after searching this turn. Null means unchanged. Preserve the existing transaction ID; do not create a replacement.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: [
        'id',
        'type',
        'amount_idr',
        'occurred_at',
        'merchant',
        'description',
        'category',
        'payment_source',
      ],
      properties: {
        id: { type: 'string' },
        type: { type: ['string', 'null'], enum: ['income', 'expense', null] },
        amount_idr: { type: ['integer', 'null'], minimum: 1 },
        occurred_at: { type: ['string', 'null'] },
        merchant: { type: ['string', 'null'] },
        description: { type: ['string', 'null'] },
        category: { type: ['string', 'null'] },
        payment_source: { type: ['string', 'null'] },
      },
    },
  };
  async run(args: Record<string, unknown>, context: ToolContext) {
    if (args.occurred_at != null &&
      (!Number.isFinite(Date.parse(String(args.occurred_at))) ||
        Date.parse(String(args.occurred_at)) > context.now.getTime()))
      return JSON.stringify({ ok: false, reason: 'Waktu transaksi tidak valid atau masih di masa depan.' });
    const input: Record<string, unknown> = {};
    for (const [source, target] of Object.entries({
      type: 'type',
      amount_idr: 'amountIdr',
      occurred_at: 'occurredAt',
      merchant: 'merchant',
      description: 'description',
      category: 'category',
      payment_source: 'paymentSource',
    })) {
      if (args[source] != null) input[target] = args[source];
    }
    const transaction = await this.finance.update(
      context.user.id,
      String(args.id),
      input,
    );
    return JSON.stringify({
      ok: true,
      ...transaction,
      title:
        transaction.merchant || transaction.description || transaction.category,
    });
  }
}

@Injectable()
export class DeleteFinancialTransactionTool implements AgentTool {
  constructor(private readonly finance: FinanceService) {}
  readonly definition: ToolDefinition = {
    type: 'function',
    name: 'delete_financial_transaction',
    strict: true,
    description:
      'Delete the explicitly selected transaction after searching this turn.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['id'],
      properties: { id: { type: 'string' } },
    },
  };
  async run(args: Record<string, unknown>, context: ToolContext) {
    await this.finance.remove(context.user.id, String(args.id));
    return JSON.stringify({ ok: true, id: args.id });
  }
}

@Injectable()
export class CreateFinancialTransactionsTool implements AgentTool {
  constructor(private readonly finance: FinanceService) {}
  readonly definition: ToolDefinition = {
    type: 'function', name: 'create_financial_transactions', strict: true,
    description: 'Record 2–20 separately specified income or expense transactions in one request. Each must have a known amount, type and time. Ask for every missing amount before calling. Do not combine purchases into one transaction.',
    parameters: { type: 'object', additionalProperties: false, required: ['transactions'], properties: {
      transactions: { type: 'array', minItems: 2, maxItems: 20, items: {
        type: 'object', additionalProperties: false,
        required: ['type', 'amount_idr', 'occurred_at', 'merchant', 'description', 'category', 'payment_source'],
        properties: transactionProperties(),
      } },
    } },
  };
  async run(args: Record<string, unknown>, context: ToolContext) {
    const inputs = args.transactions;
    if (!Array.isArray(inputs) || inputs.length < 2 || inputs.length > 20)
      return JSON.stringify({ ok: false, reason: 'Perlu 2–20 transaksi.' });
    const prepared = inputs.map((value) => {
      const input = value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
      return plainToInstance(CreateTransactionDto, {
        type: input.type, amountIdr: input.amount_idr, occurredAt: input.occurred_at,
        merchant: nullable(input.merchant), description: nullable(input.description),
        category: nullable(input.category), paymentSource: nullable(input.payment_source),
      });
    });
    if (prepared.some((input) => validateSync(input, { whitelist: true, forbidNonWhitelisted: true }).length))
      return JSON.stringify({ ok: false, reason: 'Ada transaksi tanpa nominal, jenis, atau waktu yang valid.' });
    if (prepared.some((input) => Date.parse(input.occurredAt) > context.now.getTime()))
      return JSON.stringify({ ok: false, reason: 'Ada waktu transaksi yang masih di masa depan.' });
    const created = [];
    for (const input of prepared) {
      const result = await this.finance.create(context.user, input, context.messageId);
      created.push({ ...result, title: result.merchant || result.description || result.category });
    }
    return JSON.stringify({ ok: true, transactions: created, count: created.length });
  }
}

@Injectable()
export class DeleteFinancialTransactionsTool implements AgentTool {
  constructor(private readonly finance: FinanceService) {}
  readonly definition: ToolDefinition = {
    type: 'function', name: 'delete_financial_transactions', strict: true,
    description: 'Delete 2–30 explicitly selected transaction IDs returned by search in this turn. Do not use for ambiguous matches.',
    parameters: { type: 'object', additionalProperties: false, required: ['ids'], properties: {
      ids: { type: 'array', minItems: 2, maxItems: 30, items: { type: 'string' } },
    } },
  };
  async run(args: Record<string, unknown>, context: ToolContext) {
    const ids = args.ids;
    if (!Array.isArray(ids) || ids.length < 2 || ids.length > 30 || new Set(ids).size !== ids.length || ids.some((id) => typeof id !== 'string'))
      return JSON.stringify({ ok: false, reason: 'Daftar transaksi tidak valid.' });
    for (const id of ids) await this.finance.remove(context.user.id, id);
    return JSON.stringify({ ok: true, ids, count: ids.length });
  }
}

@Injectable()
export class GetFinancialReportTool implements AgentTool {
  constructor(private readonly finance: FinanceService) {}
  readonly definition: ToolDefinition = {
    type: 'function', name: 'get_financial_report', strict: true,
    description: 'Get actual income, expense, balance, categories, transaction count and budget usage for today, this calendar week (Monday–Sunday), or this calendar month in the user timezone.',
    parameters: { type: 'object', additionalProperties: false, required: ['period'], properties: {
      period: { type: 'string', enum: ['today', 'week', 'month'] },
    } },
  };
  async run(args: Record<string, unknown>, context: ToolContext) {
    const period = args.period;
    if (!['today', 'week', 'month'].includes(String(period))) return JSON.stringify({ ok: false, reason: 'Periode tidak valid.' });
    const today = localDay(context.now, context.user.timezone);
    const range = period === 'today' ? { start: today, end: today } : budgetCycle(today, period === 'week' ? 'weekly' : 'monthly');
    const report = await this.finance.summary(context.user.id, dayStart(range.start, context.user.timezone), dayStart(addDay(range.end), context.user.timezone), context.user.timezone);
    return JSON.stringify({ ok: true, period, ...report, balance: report.income - report.expense });
  }
}

@Injectable()
export class GetLargestFinancialExpenseTool implements AgentTool {
  constructor(private readonly finance: FinanceService) {}
  readonly definition: ToolDefinition = {
    type: 'function', name: 'get_largest_financial_expense', strict: true,
    description: 'Return the single largest recorded expense transaction in an optional ISO time range. Use for the biggest/largest expense question; category totals in get_financial_report are not individual transactions.',
    parameters: { type: 'object', additionalProperties: false, required: ['from', 'to'], properties: {
      from: { type: ['string', 'null'], description: 'Inclusive ISO instant, or null for all history' },
      to: { type: ['string', 'null'], description: 'Exclusive ISO instant, or null for all history' },
    } },
  };
  async run(args: Record<string, unknown>, context: ToolContext) {
    const from = nullable(args.from);
    const to = nullable(args.to);
    if ((from && !Number.isFinite(Date.parse(from))) || (to && !Number.isFinite(Date.parse(to))))
      return JSON.stringify({ ok: false, reason: 'Rentang tanggal tidak valid.' });
    const row = await this.finance.largestExpense(context.user.id, from || undefined, to || undefined);
    return JSON.stringify({ ok: true, transactions: row ? [{
      ...row, title: row.merchant || row.description || null,
    }] : [], total: row ? 1 : 0 });
  }
}

@Injectable()
export class ListFinancialBudgetsTool implements AgentTool {
  constructor(private readonly finance: FinanceService) {}
  readonly definition: ToolDefinition = {
    type: 'function', name: 'list_financial_budgets', strict: true,
    description: 'List active budgets with IDs, cadence, limits, current period and spent amounts. Use before budget updates or deletes.',
    parameters: { type: 'object', additionalProperties: false, required: [], properties: {} },
  };
  async run(_args: Record<string, unknown>, context: ToolContext) {
    const budgets = await this.finance.budgetsList(context.user.id);
    return JSON.stringify({ ok: true, budgets, total: budgets.length });
  }
}

@Injectable()
export class CreateFinancialBudgetTool implements AgentTool {
  constructor(private readonly finance: FinanceService) {}
  readonly definition: ToolDefinition = {
    type: 'function', name: 'create_financial_budget', strict: true,
    description: 'Create an explicitly requested recurring daily, weekly or monthly budget. Ask for a missing limit or cadence. Category null means all expenses.',
    parameters: { type: 'object', additionalProperties: false, required: ['cadence', 'limit_idr', 'category'], properties: {
      cadence: { type: 'string', enum: ['daily', 'weekly', 'monthly'] }, limit_idr: { type: 'integer', minimum: 1 }, category: { type: ['string', 'null'] },
    } },
  };
  async run(args: Record<string, unknown>, context: ToolContext) {
    const budget = await this.finance.createBudget(context.user, { cadence: args.cadence as 'daily' | 'weekly' | 'monthly', limitIdr: Number(args.limit_idr), category: nullable(args.category) });
    return JSON.stringify({ ok: true, ...budget, title: budget.category || 'semua pengeluaran' });
  }
}

@Injectable()
export class UpdateFinancialBudgetTool implements AgentTool {
  constructor(private readonly finance: FinanceService) {}
  readonly definition: ToolDefinition = {
    type: 'function', name: 'update_financial_budget', strict: true,
    description: 'Update a budget found by list_financial_budgets this turn. Null means unchanged; to clear category use an empty string.',
    parameters: { type: 'object', additionalProperties: false, required: ['id', 'cadence', 'limit_idr', 'category'], properties: {
      id: { type: 'string' }, cadence: { type: ['string', 'null'], enum: ['daily', 'weekly', 'monthly', null] }, limit_idr: { type: ['integer', 'null'], minimum: 1 }, category: { type: ['string', 'null'] },
    } },
  };
  async run(args: Record<string, unknown>, context: ToolContext) {
    const budget = await this.finance.updateBudget(context.user.id, String(args.id), {
      ...(args.cadence != null ? { cadence: args.cadence as 'daily' | 'weekly' | 'monthly' } : {}),
      ...(args.limit_idr != null ? { limitIdr: Number(args.limit_idr) } : {}),
      ...(args.category != null ? { category: String(args.category) } : {}),
    });
    return JSON.stringify({ ok: true, ...budget, title: budget.category || 'semua pengeluaran' });
  }
}

@Injectable()
export class DeleteFinancialBudgetTool implements AgentTool {
  constructor(private readonly finance: FinanceService) {}
  readonly definition: ToolDefinition = {
    type: 'function', name: 'delete_financial_budget', strict: true,
    description: 'Delete a budget found by list_financial_budgets this turn.',
    parameters: { type: 'object', additionalProperties: false, required: ['id'], properties: { id: { type: 'string' } } },
  };
  async run(args: Record<string, unknown>, context: ToolContext) {
    await this.finance.deleteBudget(context.user.id, String(args.id));
    return JSON.stringify({ ok: true, id: args.id });
  }
}

function transactionProperties(): Record<string, unknown> {
  return {
    type: { type: 'string', enum: FINANCIAL_TYPES }, amount_idr: { type: 'integer', minimum: 1 },
    occurred_at: { type: 'string' }, merchant: { type: ['string', 'null'] },
    description: { type: ['string', 'null'] }, category: { type: ['string', 'null'] },
    payment_source: { type: ['string', 'null'] },
  };
}

function nullable(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}
