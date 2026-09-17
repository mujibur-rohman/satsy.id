import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  FinancialBudget,
  FinancialBudgetNotification,
  FinancialTransaction,
} from '../../database/entities/index.js';
import { FinanceController } from './finance.controller.js';
import {
  FinanceBudgetRepository,
  FinanceRepository,
} from './finance.repository.js';
import { FinanceService } from './finance.service.js';
import { AttachmentsModule } from '../attachments/attachments.module.js';

@Module({
  imports: [
    AttachmentsModule,
    TypeOrmModule.forFeature([
      FinancialTransaction,
      FinancialBudget,
      FinancialBudgetNotification,
    ]),
  ],
  controllers: [FinanceController],
  providers: [FinanceService, FinanceRepository, FinanceBudgetRepository],
  exports: [FinanceService],
})
export class FinanceModule {}
