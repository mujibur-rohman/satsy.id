import { BadRequestException, Injectable } from '@nestjs/common';
import { And, ILike, LessThan, MoreThanOrEqual } from 'typeorm';
import { plainToInstance, type ClassConstructor } from 'class-transformer';
import { validateSync } from 'class-validator';
import type { User } from '../../database/entities/index.js';
import { CreateBudgetDto } from './dto/create-budget.dto.js';
import { CreateTransactionDto } from './dto/create-transaction.dto.js';
import { QueryFinanceDto } from './dto/query-finance.dto.js';
import {
  UpdateBudgetDto,
  UpdateTransactionDto,
} from './dto/update-finance.dto.js';
import {
  addDay,
  budgetPeriods,
  fillTimeline,
  budgetCycle,
  localDay,
  dayStart,
  monthRange,
  reportPeriod,
  validateRange,
} from './finance-period.js';
import { buildFinanceReport } from './finance-report.js';
import { renderFinanceReportPdf } from './finance-report.pdf.js';
import { ReportFinanceDto } from './dto/report-finance.dto.js';
import {
  FinanceBudgetRepository,
  FinanceRepository,
} from './finance.repository.js';
import { AttachmentsRepository } from '../attachments/attachments.repository.js';
import { FoldersService } from '../attachments/folders.service.js';
import type { Attachment } from '../../database/entities/index.js';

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
    private readonly attachments: AttachmentsRepository,
    private readonly folders: FoldersService,
  ) {}

  async list(userId: string, query: QueryFinanceDto) {
    const options = this.listOptions(query);
    const limit = query.limit ?? 30;
    const offset = query.offset ?? 0;
    const [rows, total] = await this.transactions.findAndCount(userId, {
      ...options,
      relations: { sourceAttachment: true },
      take: limit,
      skip: offset,
    });
    return {
      items: rows.map(toTransactionView),
      total,
      offset,
      limit,
      nextOffset: offset + rows.length < total ? offset + rows.length : null,
    };
  }

  async export(userId: string, query: QueryFinanceDto) {
    return (
      await this.transactions.find(userId, {
        ...this.listOptions(query),
        relations: { sourceAttachment: true },
      })
    ).map(toTransactionView);
  }

  /** An A4 statement of the same numbers the dashboard shows, ready to print. */
  async report(user: User, query: ReportFinanceDto) {
    const month = monthRange(localDay(new Date(), user.timezone));
    const from = query.from ?? dayStart(month.start, user.timezone);
    const to = query.to ?? dayStart(addDay(month.end), user.timezone);
    const [summary, rows] = await Promise.all([
      this.summary(user.id, from, to, user.timezone),
      this.export(user.id, { from, to }),
    ]);
    return renderFinanceReportPdf(
      buildFinanceReport({
        owner: {
          name: user.displayName?.trim() || user.email,
          email: user.email,
        },
        timezone: user.timezone,
        summary,
        transactions: rows,
        includeTransactions: query.transactions ?? false,
      }),
    );
  }

  async largestExpense(userId: string, from?: string, to?: string) {
    validateRange(from, to);
    const occurredAt =
      from || to
        ? And(
            ...(from ? [MoreThanOrEqual(new Date(from))] : []),
            ...(to ? [LessThan(new Date(to))] : []),
          )
        : undefined;
    const [row] = await this.transactions.find(userId, {
      where: { type: 'expense', ...(occurredAt ? { occurredAt } : {}) },
      order: { amountIdr: 'DESC', occurredAt: 'DESC', id: 'DESC' },
      take: 1,
    });
    return row ? toTransactionView(row) : null;
  }

  private listOptions(query: QueryFinanceDto) {
    validateDto(QueryFinanceDto, query);
    validateRange(query.from, query.to);
    const where: Record<string, unknown> = {};
    if (query.type) where.type = query.type;
    if (query.category) where.category = query.category;
    if (query.from || query.to)
      where.occurredAt = And(
        ...(query.from ? [MoreThanOrEqual(new Date(query.from))] : []),
        ...(query.to ? [LessThan(new Date(query.to))] : []),
      );
    const search = query.search?.trim();
    const match = search
      ? ILike(`%${search.replace(/[\\%_]/g, '\\$&')}%`)
      : undefined;
    return {
      where: match
        ? ['merchant', 'description', 'category', 'paymentSource'].map(
            (key) => ({ ...where, [key]: match }),
          )
        : where,
      order: { occurredAt: 'DESC', createdAt: 'DESC', id: 'DESC' } as const,
    };
  }

  async create(
    user: User,
    dto: CreateTransactionDto,
    sourceMessageId?: string,
  ) {
    validateDto(CreateTransactionDto, dto);
    const category = normalizeCategory(dto.category);
    const sourceAttachment = sourceMessageId
      ? await this.financeAttachment(user.id, sourceMessageId)
      : null;

    if (sourceAttachment) {
      const folderId = await this.folders.systemFolderId(user.id, 'finance');
      await this.attachments.update(
        user.id,
        { id: sourceAttachment.id },
        { folderId },
      );
      sourceAttachment.folderId = folderId;
    }

    return toTransactionView(
      Object.assign(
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
          confidence: null,
          provenanceSnapshot: {},
          sourceMessageId: sourceMessageId ?? null,
          sourceAttachmentId: sourceAttachment?.id ?? null,
        }),
        { sourceAttachment },
      ),
    );
  }

  async update(userId: string, id: string, dto: Partial<CreateTransactionDto>) {
    validateDto(UpdateTransactionDto, dto);
    const transaction = await this.transactions.findOneOrFail(
      userId,
      { id },
      { relations: { sourceAttachment: true } },
    );
    for (const key of ['type', 'amountIdr'] as const) {
      if (dto[key] !== undefined)
        Object.assign(transaction, { [key]: dto[key] });
    }
    for (const key of ['merchant', 'description', 'paymentSource'] as const) {
      if (dto[key] !== undefined) transaction[key] = dto[key]?.trim() || null;
    }
    if (dto.occurredAt) transaction.occurredAt = new Date(dto.occurredAt);
    if (dto.category !== undefined)
      transaction.category = normalizeCategory(dto.category);
    return toTransactionView(
      await this.transactions.saveOwned(userId, transaction),
    );
  }

  remove(userId: string, id: string) {
    return this.transactions.softDelete(userId, { id });
  }

  async summary(
    userId: string,
    from: string,
    to: string,
    timezone = 'Asia/Jakarta',
  ) {
    validateRange(from, to);
    const { bucket, previousFrom, previousTo } = reportPeriod(from, to);
    const [summary, budgets, timeline, previous] = await Promise.all([
      this.transactions.summary(userId, from, to),
      this.budgets.find(userId, {
        where: { active: true },
        order: { category: 'ASC' },
      }),
      this.transactions.timeline(userId, from, to, bucket, timezone),
      this.transactions.summary(userId, previousFrom, previousTo),
    ]);
    const occurrences = budgets.flatMap((budget) =>
      budgetPeriods(budget, from, to).map((period) => ({ budget, period })),
    );
    const dailySpending = await Promise.all(
      budgets
        .filter((budget) => budget.cadence === 'daily')
        .map(async (budget) => {
          const periods = occurrences.filter(
            (entry) => entry.budget.id === budget.id,
          );
          if (!periods.length)
            return [budget.id, new Map<string, number>()] as const;
          const spent = await this.transactions.budgetSpentByDay(
            userId,
            periods[0].period.start,
            addDay(periods[periods.length - 1].period.end),
            budget.periodTimezone,
            budget.category,
          );
          return [budget.id, spent] as const;
        }),
    );
    const dailySpendingByBudget = new Map(dailySpending);
    const budgetViews = await Promise.all(
      occurrences.map(async ({ budget, period }) => ({
        ...toBudgetView(budget),
        periodStart: period.start,
        periodEnd: period.end,
        templateStart: budget.periodStart,
        templateEnd: budget.periodEnd,
        spentIdr:
          budget.cadence === 'daily'
            ? (dailySpendingByBudget.get(budget.id)?.get(period.start) ?? 0)
            : await this.transactions.budgetSpent(
                userId,
                period.start,
                addDay(period.end),
                budget.periodTimezone,
                budget.category,
              ),
      })),
    );
    return {
      ...summary,
      budgets: budgetViews,
      timeline: fillTimeline(timeline, from, to, timezone, bucket),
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
    const budgets = await this.budgets.find(userId, {
      where: { active: true },
      order: { periodStart: 'DESC' },
    });
    const now = new Date();
    const views = await Promise.all(
      budgets.map(async (budget) => {
        const today = localDay(now, budget.periodTimezone);
        const period = budgetPeriods(
          budget,
          dayStart(today, budget.periodTimezone),
          dayStart(addDay(today), budget.periodTimezone),
        )[0];
        if (!period) return null;
        return {
          ...toBudgetView(budget),
          periodStart: period.start,
          periodEnd: period.end,
          templateStart: budget.periodStart,
          templateEnd: budget.periodEnd,
          spentIdr: await this.transactions.budgetSpent(
            userId,
            period.start,
            addDay(period.end),
            budget.periodTimezone,
            budget.category,
          ),
        };
      }),
    );
    return views.filter((budget) => budget !== null);
  }

  createBudget(user: User, dto: CreateBudgetDto) {
    validateDto(CreateBudgetDto, dto);
    const period = budgetCycle(
      localDay(new Date(), user.timezone),
      dto.cadence,
    );
    return this.budgets
      .create(user.id, {
        periodStart: period.start,
        periodEnd: period.end,
        limitIdr: dto.limitIdr,
        repeatMonthly: dto.cadence === 'monthly',
        cadence: dto.cadence,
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
    validateDto(UpdateBudgetDto, dto);
    const budget = await this.budgets.findOneOrFail(userId, { id });
    const previousCadence =
      budget.cadence ?? (budget.repeatMonthly ? 'monthly' : null);
    const cadence = dto.cadence ?? previousCadence;
    const period =
      cadence && cadence !== previousCadence
        ? budgetCycle(localDay(new Date(), budget.periodTimezone), cadence)
        : { start: budget.periodStart, end: budget.periodEnd };
    Object.assign(budget, {
      ...(dto.limitIdr !== undefined ? { limitIdr: dto.limitIdr } : {}),
      cadence,
      repeatMonthly: cadence === 'monthly',
      periodStart: period.start,
      periodEnd: period.end,
      ...(dto.category !== undefined
        ? { category: dto.category ? normalizeCategory(dto.category) : null }
        : {}),
    });
    return toBudgetView(await this.budgets.saveOwned(userId, budget));
  }

  async deleteBudget(userId: string, id: string) {
    return this.budgets.softDelete(userId, { id });
  }

  /** The file that caused a finance capture, if the message carried one. */
  private async financeAttachment(userId: string, messageId: string) {
    const files = await this.attachments.forMessage(userId, messageId);

    return (
      files.find(
        (file) =>
          !!file.storageKey &&
          (file.mimeType.startsWith('audio/') ||
            file.mimeType.startsWith('image/') ||
            file.mimeType === 'application/pdf'),
      ) ?? null
    );
  }
}

function toTransactionView(
  transaction: import('../../database/entities/index.js').FinancialTransaction,
) {
  const attachment =
    transaction.sourceAttachment?.userId === transaction.userId
      ? transaction.sourceAttachment
      : null;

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
    attachment: attachment ? toFinanceAttachmentView(attachment) : null,
    createdAt: transaction.createdAt,
  };
}

function toFinanceAttachmentView(attachment: Attachment) {
  return {
    id: attachment.id,
    kind: attachment.mimeType.startsWith('audio/')
      ? ('audio' as const)
      : attachment.mimeType.startsWith('image/')
        ? ('image' as const)
        : ('pdf' as const),
    filename: attachment.filename,
    mimeType: attachment.mimeType,
    sizeBytes: Number(attachment.sizeBytes ?? 0),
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
    repeatMonthly: budget.repeatMonthly,
    cadence: budget.cadence ?? (budget.repeatMonthly ? 'monthly' : null),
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

function validateDto<T extends object>(type: ClassConstructor<T>, dto: object) {
  const errors = validateSync(plainToInstance(type, dto), {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  if (errors.length)
    throw new BadRequestException(
      errors
        .flatMap((error) => Object.values(error.constraints ?? {}))
        .join('; '),
    );
}
