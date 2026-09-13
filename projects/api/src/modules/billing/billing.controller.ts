import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
} from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';
import { ApiCookieAuth, ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsIn, IsOptional, IsUUID } from 'class-validator';
import {
  BILLING_PLANS,
  type BillingPlan,
  type User,
} from '../../database/entities/index.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Public } from '../auth/decorators/public.decorator.js';
import { BillingService } from './billing.service.js';
class CheckoutDto {
  @ApiProperty({ enum: BILLING_PLANS })
  @IsIn(BILLING_PLANS)
  plan: BillingPlan;
  @ApiProperty({ format: 'uuid' }) @IsUUID() requestKey: string;
}

class TestPlanDto {
  @ApiProperty({ enum: ['free', 'pro', 'max'] })
  @IsIn(['free', 'pro', 'max'])
  plan: 'free' | 'pro' | 'max';
  @ApiProperty({ enum: ['monthly', 'yearly'], required: false })
  @IsOptional()
  @IsIn(['monthly', 'yearly'])
  period?: 'monthly' | 'yearly';
}
@ApiTags('billing')
@ApiCookieAuth('session')
@Controller('billing')
export class BillingController {
  constructor(private readonly billing: BillingService) {}
  @Get() summary(@CurrentUser() user: User) {
    return this.billing.summary(user);
  }
  @Post('checkout') checkout(
    @CurrentUser() user: User,
    @Body() body: CheckoutDto,
  ) {
    return this.billing.checkout(user, body.plan, body.requestKey);
  }
  @Post('test-plan') testPlan(
    @CurrentUser() user: User,
    @Body() body: TestPlanDto,
  ) {
    return this.billing.testPlan(user, body.plan, body.period);
  }
  @Get('payments') history(@CurrentUser() user: User) {
    return this.billing.history(user.id);
  }
  @Post('payments/:id/check') @HttpCode(200) check(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.billing.refresh(user.id, id);
  }
  @Public() @Post('webhooks/tripay') @HttpCode(200) webhook(
    @Body() body: Record<string, unknown>,
    @Req() request: RawBodyRequest<Request>,
    @Headers('x-callback-signature') signature: string | undefined,
    @Headers('x-callback-event') event: string | undefined,
  ) {
    return this.billing.webhook(body, request.rawBody, signature, event);
  }
}
