import { PartialType } from '@nestjs/swagger';
import { CreateTransactionDto } from './create-transaction.dto.js';
import { CreateBudgetDto } from './create-budget.dto.js';

export class UpdateTransactionDto extends PartialType(CreateTransactionDto, {
  skipNullProperties: false,
}) {}
export class UpdateBudgetDto extends PartialType(CreateBudgetDto, {
  skipNullProperties: false,
}) {}
