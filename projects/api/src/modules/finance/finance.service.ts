import { BadRequestException, Injectable } from '@nestjs/common';
import { Between } from 'typeorm';
import type { User } from '../../database/entities/index.js';
import { CreateBudgetDto } from './dto/create-budget.dto.js';
import { CreateTransactionDto } from './dto/create-transaction.dto.js';
import { QueryFinanceDto } from './dto/query-finance.dto.js';
import { FinanceBudgetRepository, FinanceRepository } from './finance.repository.js';

export const FINANCE_CATEGORIES = ['gaji', 'freelance', 'makanan', 'transportasi', 'hunian', 'utilitas', 'kesehatan', 'belanja', 'hiburan', 'pendidikan', 'langganan', 'cicilan', 'lainnya'] as const;

@Injectable()
export class FinanceService {
  constructor(private readonly transactions: FinanceRepository, private readonly budgets: FinanceBudgetRepository) {}

  async list(userId: string, query: QueryFinanceDto) {
    const where: Record<string, unknown> = {};
    if (query.type) where.type = query.type;
    if (query.status) where.status = query.status;
    if (query.category) where.category = query.category;
    if (query.from && query.to) where.occurredAt = Between(new Date(query.from), new Date(query.to));
    const rows = await this.transactions.find(userId, { where, order: { occurredAt: 'DESC', createdAt: 'DESC' }, take: 100 });
    return rows.map(toTransactionView);
  }

  async create(user: User, dto: CreateTransactionDto) {
    const category = normalizeCategory(dto.category);
    return toTransactionView(await this.transactions.create(user.id, {
      type: dto.type, amountIdr: dto.amountIdr, occurredAt: new Date(dto.occurredAt),
      occurredTimezone: user.timezone, merchant: dto.merchant?.trim() || null,
      description: dto.description?.trim() || null, category,
      paymentSource: dto.paymentSource?.trim() || null, status: 'confirmed', confidence: 1,
      provenanceSnapshot: {}, sourceMessageId: dto.sourceMessageId ?? null, sourceAttachmentId: null,
    }));
  }

  async update(userId: string, id: string, dto: Partial<CreateTransactionDto>) {
    const transaction = await this.transactions.findOneOrFail(userId, { id });
    Object.assign(transaction, {
      ...dto,
      ...(dto.occurredAt ? { occurredAt: new Date(dto.occurredAt) } : {}),
      ...(dto.category ? { category: normalizeCategory(dto.category) } : {}),
    });
    return toTransactionView(await this.transactions.saveOwned(userId, transaction));
  }

  remove(userId: string, id: string) { return this.transactions.softDelete(userId, { id }); }

  async summary(userId: string, from: string, to: string) {
    const [summary, budgets] = await Promise.all([
      this.transactions.summary(userId, from, to),
      this.budgets.find(userId, { where: { active: true, periodStart: Between(from.slice(0, 10), to.slice(0, 10)) }, order: { category: 'ASC' } }),
    ]);
    const transactions = await this.transactions.find(userId, { where: { status: 'confirmed', type: 'expense', occurredAt: Between(new Date(from), new Date(to)) } });
    return {
      ...summary,
      budgets: budgets.map((budget) => ({ ...toBudgetView(budget), spentIdr: transactions.filter((item) => !budget.category || item.category === budget.category).reduce((sum, item) => sum + item.amountIdr, 0) })),
      from, to,
    };
  }

  async budgetsList(userId: string) { return (await this.budgets.find(userId, { where: { active: true }, order: { periodStart: 'DESC' } })).map(toBudgetView); }

  createBudget(user: User, dto: CreateBudgetDto) {
    if (dto.periodEnd < dto.periodStart) throw new BadRequestException('Period budget tidak valid');
    return this.budgets.create(user.id, { ...dto, periodTimezone: user.timezone, category: dto.category ? normalizeCategory(dto.category) : null, active: true }).then(toBudgetView);
  }

  async deleteBudget(userId: string, id: string) { return this.budgets.softDelete(userId, { id }); }
}

function toTransactionView(transaction: import('../../database/entities/index.js').FinancialTransaction) {
  return {
    id: transaction.id, type: transaction.type, amountIdr: transaction.amountIdr,
    occurredAt: transaction.occurredAt, occurredTimezone: transaction.occurredTimezone,
    merchant: transaction.merchant, description: transaction.description,
    category: transaction.category, paymentSource: transaction.paymentSource,
    status: transaction.status, createdAt: transaction.createdAt,
  };
}

function toBudgetView(budget: import('../../database/entities/index.js').FinancialBudget) {
  return {
    id: budget.id, periodStart: budget.periodStart, periodEnd: budget.periodEnd,
    periodTimezone: budget.periodTimezone, category: budget.category,
    limitIdr: budget.limitIdr, active: budget.active,
  };
}

function normalizeCategory(value?: string): string {
  const normalized = value?.trim().toLocaleLowerCase('id-ID');
  if (!normalized) return 'lainnya';
  if (['makan', 'restoran', 'kuliner'].includes(normalized)) return 'makanan';
  return (FINANCE_CATEGORIES as readonly string[]).includes(normalized) ? normalized : 'lainnya';
}
