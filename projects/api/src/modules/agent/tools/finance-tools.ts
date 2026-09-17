import { Injectable } from '@nestjs/common';
import { FINANCIAL_TYPES } from '../../../database/entities/index.js';
import { FinanceService } from '../../finance/finance.service.js';
import type { ToolDefinition } from '../responses-client.js';
import type { AgentTool, ToolContext } from './agent-tool.js';

@Injectable()
export class CreateFinancialTransactionTool implements AgentTool {
  constructor(private readonly finance: FinanceService) {}
  readonly definition: ToolDefinition = {
    type: 'function', name: 'create_financial_transaction', strict: true,
    description: 'Record a personal income or expense immediately when the user mentions it. Use for explicit financial capture, not generic receipt reminders.',
    parameters: {
      type: 'object', additionalProperties: false,
      required: ['type', 'amount_idr', 'occurred_at', 'merchant', 'description', 'category', 'payment_source'],
      properties: {
        type: { type: 'string', enum: FINANCIAL_TYPES },
        amount_idr: { type: 'integer', minimum: 1 },
        occurred_at: { type: 'string', description: 'ISO date-time in the user timezone' },
        merchant: { type: ['string', 'null'] }, description: { type: ['string', 'null'] },
        category: { type: ['string', 'null'] }, payment_source: { type: ['string', 'null'] },
      },
    },
  };
  async run(args: Record<string, unknown>, context: ToolContext): Promise<string> {
    const amount = Number(args.amount_idr);
    if (!Number.isInteger(amount) || amount < 1 || !(FINANCIAL_TYPES as readonly string[]).includes(String(args.type))) return 'Unable to record: invalid transaction amount or type.';
    const transaction = await this.finance.create(context.user, {
      type: String(args.type) as 'income' | 'expense', amountIdr: amount,
      occurredAt: String(args.occurred_at), merchant: nullable(args.merchant),
      description: nullable(args.description), category: nullable(args.category), paymentSource: nullable(args.payment_source),
      sourceMessageId: context.messageId,
    });
    return `Recorded ${transaction.type} of Rp${transaction.amountIdr.toLocaleString('id-ID')} in ${transaction.category}. Transaction id: ${transaction.id}`;
  }
}

function nullable(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}
