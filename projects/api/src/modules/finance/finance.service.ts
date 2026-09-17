import { BadRequestException, Injectable } from '@nestjs/common';
import { And, Between, LessThan, MoreThanOrEqual } from 'typeorm';
import type { FinancialBudget, User } from '../../database/entities/index.js';
import { CreateBudgetDto } from './dto/create-budget.dto.js';
import { CreateTransactionDto } from './dto/create-transaction.dto.js';
import { QueryFinanceDto } from './dto/query-finance.dto.js';
import {
  FinanceBudgetRepository,
  FinanceRepository,
} from './finance.repository.js';

export const FINANCE_CATEGORIES = [
  'gaji',
  'freelance',
  'makanan',
  'transportasi',
  'hunian',
  'utilitas',
  'kesehatan',
  'belanja',
  'hiburan',
  'pendidikan',
  'langganan',
  'cicilan',
  'lainnya',
] as const;

@Injectable()
export class FinanceService {
  constructor(
    private readonly transactions: FinanceRepository,
    private readonly budgets: FinanceBudgetRepository,
  ) {}

  async list(userId: string, query: QueryFinanceDto) {
    const where: Record<string, unknown> = {};
    if (query.type) where.type = query.type;
    if (query.status) where.status = query.status;
    if (query.category) where.category = query.category;
    if (query.from && query.to)
      where.occurredAt = And(
        MoreThanOrEqual(new Date(query.from)),
        LessThan(new Date(query.to)),
      );
    const rows = await this.transactions.find(userId, {
      where,
      order: { occurredAt: 'DESC', createdAt: 'DESC' },
      take: 100,
    });
    return rows.map(toTransactionView);
  }

  async create(user: User, dto: CreateTransactionDto) {
    const category = normalizeCategory(dto.category);
    return toTransactionView(
      await this.transactions.create(user.id, {
        type: dto.type,
        amountIdr: dto.amountIdr,
        occurredAt: new Date(dto.occurredAt),
        occurredTimezone: user.timezone,
        merchant: dto.merchant?.trim() || null,
        description: dto.description?.trim() || null,
        category,
        paymentSource: dto.paymentSource?.trim() || null,
        status: 'confirmed',
        confidence: 1,
        provenanceSnapshot: {},
        sourceMessageId: dto.sourceMessageId ?? null,
        sourceAttachmentId: null,
      }),
    );
  }

  async update(userId: string, id: string, dto: Partial<CreateTransactionDto>) {
    const transaction = await this.transactions.findOneOrFail(userId, { id });
    Object.assign(transaction, {
      ...dto,
      ...(dto.occurredAt ? { occurredAt: new Date(dto.occurredAt) } : {}),
      ...(dto.category ? { category: normalizeCategory(dto.category) } : {}),
    });
    return toTransactionView(
      await this.transactions.saveOwned(userId, transaction),
    );
  }

  remove(userId: string, id: string) {
    return this.transactions.softDelete(userId, { id });
  }

  async summary(userId: string, from: string, to: string) {
    const { bucket, previousFrom, previousTo } = reportPeriod(from, to);
    const [summary, budgets, timeline, previous] = await Promise.all([
      this.transactions.summary(userId, from, to),
      this.budgets.find(userId, {
        where: {
          active: true,
          periodStart: Between(from.slice(0, 10), to.slice(0, 10)),
        },
        order: { category: 'ASC' },
      }),
      this.transactions.timeline(userId, from, to, bucket),
      this.transactions.summary(userId, previousFrom, previousTo),
    ]);
    const transactions = await this.transactions.find(userId, {
      where: {
        status: 'confirmed',
        type: 'expense',
        occurredAt: And(
          MoreThanOrEqual(new Date(from)),
          LessThan(new Date(to)),
        ),
      },
    });
    return {
      ...summary,
      budgets: budgets.map((budget: FinancialBudget) => ({
        ...toBudgetView(budget),
        spentIdr: transactions
          .filter(
            (item) => !budget.category || item.category === budget.category,
          )
          .reduce((sum, item) => sum + item.amountIdr, 0),
      })),
      timeline,
      comparison: {
        from: previousFrom,
        to: previousTo,
        income: previous.income,
        expense: previous.expense,
      },
      from,
      to,
    };
  }

  async budgetsList(userId: string) {
    return (
      await this.budgets.find(userId, {
        where: { active: true },
        order: { periodStart: 'DESC' },
      })
    ).map(toBudgetView);
  }

  createBudget(user: User, dto: CreateBudgetDto) {
    if (dto.periodEnd < dto.periodStart)
      throw new BadRequestException('Period budget tidak valid');
    return this.budgets
      .create(user.id, {
        ...dto,
        periodTimezone: user.timezone,
        category: dto.category ? normalizeCategory(dto.category) : null,
        active: true,
      })
      .then(toBudgetView);
  }

  async updateBudget(
    userId: string,
    id: string,
    dto: Partial<CreateBudgetDto>,
  ) {
    const budget = await this.budgets.findOneOrFail(userId, { id });
    const periodStart = dto.periodStart ?? budget.periodStart;
    const periodEnd = dto.periodEnd ?? budget.periodEnd;
    if (periodEnd < periodStart)
      throw new BadRequestException('Period budget tidak valid');
    Object.assign(budget, {
      ...dto,
      periodStart,
      periodEnd,
      ...(dto.category !== undefined
        ? { category: dto.category ? normalizeCategory(dto.category) : null }
        : {}),
    });
    return toBudgetView(await this.budgets.saveOwned(userId, budget));
  }

  async deleteBudget(userId: string, id: string) {
    return this.budgets.softDelete(userId, { id });
  }
}

function toTransactionView(
  transaction: import('../../database/entities/index.js').FinancialTransaction,
) {
  return {
    id: transaction.id,
    type: transaction.type,
    amountIdr: transaction.amountIdr,
    occurredAt: transaction.occurredAt,
    occurredTimezone: transaction.occurredTimezone,
    merchant: transaction.merchant,
    description: transaction.description,
    category: transaction.category,
    paymentSource: transaction.paymentSource,
    status: transaction.status,
    createdAt: transaction.createdAt,
  };
}

function toBudgetView(
  budget: import('../../database/entities/index.js').FinancialBudget,
) {
  return {
    id: budget.id,
    periodStart: budget.periodStart,
    periodEnd: budget.periodEnd,
    periodTimezone: budget.periodTimezone,
    category: budget.category,
    limitIdr: budget.limitIdr,
    active: budget.active,
  };
}

function normalizeCategory(value?: string): string {
  const normalized = value?.trim().toLocaleLowerCase('id-ID');
  if (!normalized) return 'lainnya';
  if (['makan', 'restoran', 'kuliner'].includes(normalized)) return 'makanan';
  return (FINANCE_CATEGORIES as readonly string[]).includes(normalized)
    ? normalized
    : 'lainnya';
}

function reportPeriod(from: string, to: string) {
  const start = new Date(from).getTime();
  const end = new Date(to).getTime();
  const duration = Math.max(end - start, 24 * 60 * 60 * 1000);
  const days = duration / (24 * 60 * 60 * 1000);
  const bucket = days <= 14 ? 'day' : days <= 90 ? 'week' : 'month';
  return {
    bucket: bucket as 'day' | 'week' | 'month',
    previousFrom: new Date(start - duration).toISOString(),
    previousTo: new Date(start).toISOString(),
  };
}
