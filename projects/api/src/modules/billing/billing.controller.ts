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
import { IsIn, IsUUID } from 'class-validator';
import type { BillingPlan, User } from '../../database/entities/index.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Public } from '../auth/decorators/public.decorator.js';
import { BillingService } from './billing.service.js';
class CheckoutDto {
  @ApiProperty({ enum: ['pro_monthly', 'pro_yearly'] })
  @IsIn(['pro_monthly', 'pro_yearly'])
  plan: BillingPlan;
  @ApiProperty({ format: 'uuid' }) @IsUUID() requestKey: string;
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
