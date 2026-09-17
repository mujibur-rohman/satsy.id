import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import type { User } from '../../database/entities/index.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { CreateBudgetDto } from './dto/create-budget.dto.js';
import { CreateTransactionDto } from './dto/create-transaction.dto.js';
import { QueryFinanceDto } from './dto/query-finance.dto.js';
import { FinanceService } from './finance.service.js';

@ApiTags('finance')
@ApiCookieAuth('session')
@Controller('finance')
export class FinanceController {
  constructor(private readonly finance: FinanceService) {}

  @Get('transactions') list(@CurrentUser() user: User, @Query() query: QueryFinanceDto) { return this.finance.list(user.id, query); }
  @Post('transactions') create(@CurrentUser() user: User, @Body() body: CreateTransactionDto) { return this.finance.create(user, body); }
  @Patch('transactions/:id') update(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() body: Partial<CreateTransactionDto>) { return this.finance.update(user.id, id, body); }
  @Delete('transactions/:id') remove(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) { return this.finance.remove(user.id, id); }
  @Get('budgets') budgets(@CurrentUser() user: User) { return this.finance.budgetsList(user.id); }
  @Post('budgets') createBudget(@CurrentUser() user: User, @Body() body: CreateBudgetDto) { return this.finance.createBudget(user, body); }
  @Patch('budgets/:id') updateBudget(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() body: Partial<CreateBudgetDto>) { return this.finance.updateBudget(user.id, id, body); }
  @Delete('budgets/:id') deleteBudget(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) { return this.finance.deleteBudget(user.id, id); }
  @Get('summary') summary(@CurrentUser() user: User, @Query('from') from: string, @Query('to') to: string) {
    const now = new Date();
    const start = from ?? new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
    const end = to ?? new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toISOString();
    return this.finance.summary(user.id, start, end);
  }
}
