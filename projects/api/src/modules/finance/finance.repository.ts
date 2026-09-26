import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  FinancialBudget,
  FinancialTransaction,
} from '../../database/entities/index.js';
import { ScopedRepository } from '../../database/scoped.repository.js';

@Injectable()
export class FinanceRepository extends ScopedRepository<FinancialTransaction> {
  constructor(
    @InjectRepository(FinancialTransaction)
    repository: Repository<FinancialTransaction>,
  ) {
    super(repository);
  }
  protected override get resourceLabel(): string {
    return 'Transaksi keuangan';
  }
  async summary(userId: string, from: string, to: string) {
    const row = await this.scopedQueryBuilder(userId, 'transaction')
      .select(
        `COALESCE(SUM(transaction.amount_idr) FILTER (WHERE transaction.type = 'income'), 0)`,
        'income',
      )
      .addSelect(
        `COALESCE(SUM(transaction.amount_idr) FILTER (WHERE transaction.type = 'expense'), 0)`,
        'expense',
      )
      .addSelect('COUNT(*)', 'transactionCount')
      .andWhere(
        'transaction.occurred_at >= :from AND transaction.occurred_at < :to',
        { from, to },
      )
      .andWhere('transaction.deleted_at IS NULL')
      .getRawOne<{
        income: string;
        expense: string;
        transactionCount: string;
      }>();
    const categories = await this.scopedQueryBuilder(userId, 'transaction')
      .select('transaction.category', 'category')
      .addSelect('SUM(transaction.amount_idr)', 'amount')
      .andWhere("transaction.type = 'expense'")
      .andWhere(
        'transaction.occurred_at >= :from AND transaction.occurred_at < :to',
        { from, to },
      )
      .andWhere('transaction.deleted_at IS NULL')
      .groupBy('transaction.category')
      .orderBy('amount', 'DESC')
      .getRawMany<{ category: string; amount: string }>();
    const sourceExpression = "COALESCE(NULLIF(LOWER(BTRIM(transaction.payment_source)), ''), '')";
    const sources = await this.scopedQueryBuilder(userId, 'transaction')
      .select("MIN(NULLIF(BTRIM(transaction.payment_source), ''))", 'source')
      .addSelect("COALESCE(SUM(transaction.amount_idr) FILTER (WHERE transaction.type = 'income'), 0)", 'income')
      .addSelect("COALESCE(SUM(transaction.amount_idr) FILTER (WHERE transaction.type = 'expense'), 0)", 'expense')
      .addSelect('COUNT(*)', 'count')
      .andWhere('transaction.occurred_at >= :from AND transaction.occurred_at < :to', { from, to })
      .andWhere('transaction.deleted_at IS NULL')
      .groupBy(sourceExpression)
      .orderBy('expense', 'DESC')
      .getRawMany<{ source: string; income: string; expense: string; count: string }>();
    return {
      income: Number(row?.income ?? 0),
      expense: Number(row?.expense ?? 0),
      transactionCount: Number(row?.transactionCount ?? 0),
      categories: categories.map((item) => ({
        category: item.category,
        amount: Number(item.amount),
      })),
      sources: sources.map((item) => ({
        source: item.source || null,
        income: Number(item.income),
        expense: Number(item.expense),
        count: Number(item.count),
      })),
    };
  }

  async budgetSpent(
    userId: string,
    start: string,
    end: string,
    timezone: string,
    category: string | null,
  ) {
    const query = this.scopedQueryBuilder(userId, 'transaction')
      .select('COALESCE(SUM(transaction.amount_idr), 0)', 'amount')
      .andWhere("transaction.type = 'expense'")
      .andWhere(
        'transaction.occurred_at >= (CAST(:start AS timestamp) AT TIME ZONE :timezone)',
        { start, timezone },
      )
      .andWhere(
        'transaction.occurred_at < (CAST(:end AS timestamp) AT TIME ZONE :timezone)',
        { end },
      )
      .andWhere('transaction.deleted_at IS NULL');
    if (category)
      query.andWhere('transaction.category = :category', { category });
    const row = await query.getRawOne<{ amount: string }>();
    return Number(row?.amount ?? 0);
  }

  async budgetSpentByDay(
    userId: string,
    start: string,
    end: string,
    timezone: string,
    category: string | null,
  ): Promise<Map<string, number>> {
    const day = "TO_CHAR(transaction.occurred_at AT TIME ZONE :timezone, 'YYYY-MM-DD')";
    const query = this.scopedQueryBuilder(userId, 'transaction')
      .select(day, 'day')
      .addSelect('SUM(transaction.amount_idr)', 'amount')
      .andWhere("transaction.type = 'expense'")
      .andWhere(
        'transaction.occurred_at >= (CAST(:start AS timestamp) AT TIME ZONE :timezone)',
        { start, timezone },
      )
      .andWhere(
        'transaction.occurred_at < (CAST(:end AS timestamp) AT TIME ZONE :timezone)',
        { end },
      )
      .andWhere('transaction.deleted_at IS NULL')
      .groupBy(day);
    if (category)
      query.andWhere('transaction.category = :category', { category });
    const rows = await query.getRawMany<{ day: string; amount: string }>();
    return new Map(rows.map((row) => [row.day, Number(row.amount)]));
  }

  async timeline(
    userId: string,
    from: string,
    to: string,
    bucket: 'day' | 'week' | 'month',
    timezone = 'Asia/Jakarta',
  ) {
    const rows = await this.scopedQueryBuilder(userId, 'transaction')
      .select(
        `TO_CHAR(DATE_TRUNC('${bucket}', transaction.occurred_at AT TIME ZONE :timezone), 'YYYY-MM-DD')`,
        'bucket',
      )
      .setParameter('timezone', timezone)
      .addSelect(
        `COALESCE(SUM(transaction.amount_idr) FILTER (WHERE transaction.type = 'income'), 0)`,
        'income',
      )
      .addSelect(
        `COALESCE(SUM(transaction.amount_idr) FILTER (WHERE transaction.type = 'expense'), 0)`,
        'expense',
      )
      .andWhere(
        'transaction.occurred_at >= :from AND transaction.occurred_at < :to',
        { from, to },
      )
      .andWhere('transaction.deleted_at IS NULL')
      .groupBy('bucket')
      .orderBy('bucket', 'ASC')
      .getRawMany<{ bucket: string; income: string; expense: string }>();

    return rows.map((item) => ({
      bucket: item.bucket,
      income: Number(item.income ?? 0),
      expense: Number(item.expense ?? 0),
    }));
  }
}

@Injectable()
export class FinanceBudgetRepository extends ScopedRepository<FinancialBudget> {
  constructor(
    @InjectRepository(FinancialBudget) repository: Repository<FinancialBudget>,
  ) {
    super(repository);
  }
  protected override get resourceLabel(): string {
    return 'Budget';
  }
}
