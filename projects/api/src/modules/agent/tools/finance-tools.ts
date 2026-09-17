import { Injectable } from '@nestjs/common';
import { FINANCIAL_TYPES } from '../../../database/entities/index.js';
import { FinanceService } from '../../finance/finance.service.js';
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
      'Record an explicitly requested personal income or expense. Ask for missing amount/type/date; never invent them. Do not record transfers or wallet top-ups between own accounts as expenses. Use needs_review when category or source is uncertain. Not for hypothetical purchases or financial advice.',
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
        'status',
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
        status: { type: 'string', enum: ['confirmed', 'needs_review'] },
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
        status: args.status === 'needs_review' ? 'needs_review' : 'confirmed',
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
export class UpdateFinancialTransactionTool implements AgentTool {
  constructor(private readonly finance: FinanceService) {}
  readonly definition: ToolDefinition = {
    type: 'function',
    name: 'update_financial_transaction',
    strict: true,
    description:
      'Correct an existing transaction after searching this turn. Null means unchanged. Preserve the existing transaction ID; do not create a replacement. Confirm status only when the user has checked the details.',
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
        'status',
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
        status: {
          type: ['string', 'null'],
          enum: ['confirmed', 'needs_review', null],
        },
      },
    },
  };
  async run(args: Record<string, unknown>, context: ToolContext) {
    const input: Record<string, unknown> = {};
    for (const [source, target] of Object.entries({
      type: 'type',
      amount_idr: 'amountIdr',
      occurred_at: 'occurredAt',
      merchant: 'merchant',
      description: 'description',
      category: 'category',
      payment_source: 'paymentSource',
      status: 'status',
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

function nullable(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}
