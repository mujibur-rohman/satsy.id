import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { ApiCookieAuth, ApiProduces, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import type { User } from '../../database/entities/index.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { CreateBudgetDto } from './dto/create-budget.dto.js';
import { CreateTransactionDto } from './dto/create-transaction.dto.js';
import { QueryFinanceDto } from './dto/query-finance.dto.js';
import { ReportFinanceDto } from './dto/report-finance.dto.js';
import { FINANCE_CATEGORIES, FinanceService } from './finance.service.js';
import {
  UpdateBudgetDto,
  UpdateTransactionDto,
} from './dto/update-finance.dto.js';
import { addDay, dayStart, localDay, monthRange } from './finance-period.js';

@ApiTags('finance')
@ApiCookieAuth('session')
@Controller('finance')
export class FinanceController {
  constructor(private readonly finance: FinanceService) {}

  @Get('categories') categories() {
    return FINANCE_CATEGORIES;
  }

  @Get('report.pdf')
  @ApiProduces('application/pdf')
  async report(
    @CurrentUser() user: User,
    @Query() query: ReportFinanceDto,
    @Res() response: Response,
  ): Promise<void> {
    const pdf = await this.finance.report(user, query);
    const stamp = localDay(new Date(), user.timezone);
    response.setHeader('content-type', 'application/pdf');
    response.setHeader(
      'content-disposition',
      `attachment; filename="satsy-keuangan-${stamp}.pdf"`,
    );
    response.setHeader('content-length', String(pdf.byteLength));
    response.send(pdf);
  }

  @Get('transactions/export') export(
    @CurrentUser() user: User,
    @Query() query: QueryFinanceDto,
  ) {
    return this.finance.export(user.id, query);
  }

  @Get('transactions') list(
    @CurrentUser() user: User,
    @Query() query: QueryFinanceDto,
  ) {
    return this.finance.list(user.id, query);
  }
  @Post('transactions') create(
    @CurrentUser() user: User,
    @Body() body: CreateTransactionDto,
  ) {
    return this.finance.create(user, body);
  }
  @Patch('transactions/:id') update(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateTransactionDto,
  ) {
    return this.finance.update(user.id, id, body);
  }
  @Delete('transactions/:id') remove(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.finance.remove(user.id, id);
  }
  @Get('budgets') budgets(@CurrentUser() user: User) {
    return this.finance.budgetsList(user.id);
  }
  @Post('budgets') createBudget(
    @CurrentUser() user: User,
    @Body() body: CreateBudgetDto,
  ) {
    return this.finance.createBudget(user, body);
  }
  @Patch('budgets/:id') updateBudget(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateBudgetDto,
  ) {
    return this.finance.updateBudget(user.id, id, body);
  }
  @Delete('budgets/:id') deleteBudget(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.finance.deleteBudget(user.id, id);
  }
  @Get('summary') summary(
    @CurrentUser() user: User,
    @Query() query: QueryFinanceDto,
  ) {
    const now = new Date();
    const month = monthRange(localDay(now, user.timezone));
    const start = query.from ?? dayStart(month.start, user.timezone);
    const end = query.to ?? dayStart(addDay(month.end), user.timezone);
    return this.finance.summary(user.id, start, end, user.timezone);
  }
}
