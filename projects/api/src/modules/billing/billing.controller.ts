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
import {
  IsIn,
  IsInt,
  IsOptional,
  IsUUID,
  Matches,
  Max,
  Min,
} from 'class-validator';
import {
  BILLING_PLANS,
  type BillingPlan,
  type User,
} from '../../database/entities/index.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Public } from '../auth/decorators/public.decorator.js';
import { BillingService, paymentView } from './billing.service.js';
class CheckoutDto {
  @ApiProperty({ enum: BILLING_PLANS })
  @IsIn(BILLING_PLANS)
  plan: BillingPlan;
  /** A code from `GET /billing/channels`, e.g. `QRIS2` or `BRIVA`. */
  @ApiProperty({ example: 'QRIS2' })
  @Matches(/^[A-Z0-9_]{2,32}$/)
  method: string;
  @ApiProperty({ format: 'uuid' }) @IsUUID() requestKey: string;
}

class TestPlanDto {
  @ApiProperty({ enum: ['free', 'small', 'pro', 'max'] })
  @IsIn(['free', 'small', 'pro', 'max'])
  plan: 'free' | 'small' | 'pro' | 'max';
  @ApiProperty({ enum: ['monthly', 'yearly'], required: false })
  @IsOptional()
  @IsIn(['monthly', 'yearly'])
  period?: 'monthly' | 'yearly';
}
class EnergyCheckoutDto {
  @ApiProperty({
    minimum: 100,
    maximum: 100000,
    description: 'Rp100 per energy; minimum Rp10.000',
  })
  @IsInt()
  @Min(100)
  @Max(100000)
  units: number;
  @ApiProperty({ example: 'QRIS2' })
  @Matches(/^[A-Z0-9_]{2,32}$/)
  method: string;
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
  @Get('channels') channels() {
    return this.billing.channels();
  }
  @Post('checkout') async checkout(
    @CurrentUser() user: User,
    @Body() body: CheckoutDto,
  ) {
    return paymentView(
      await this.billing.checkout(
        user,
        body.plan,
        body.method,
        body.requestKey,
      ),
    );
  }
  @Post('energy/checkout') async energyCheckout(
    @CurrentUser() user: User,
    @Body() body: EnergyCheckoutDto,
  ) {
    return paymentView(
      await this.billing.checkoutEnergy(
        user,
        body.units,
        body.method,
        body.requestKey,
      ),
    );
  }
  /** No refund: the plan stays until its end date, then drops to free. */
  @Post('cancel') @HttpCode(200) cancel(@CurrentUser() user: User) {
    return this.billing.cancel(user);
  }
  @Post('resume') @HttpCode(200) resume(@CurrentUser() user: User) {
    return this.billing.resume(user);
  }
  @Post('test-plan') testPlan(
    @CurrentUser() user: User,
    @Body() body: TestPlanDto,
  ) {
    return this.billing.testPlan(user, body.plan, body.period);
  }
  @Get('payments') async history(@CurrentUser() user: User) {
    const now = new Date();
    return (await this.billing.history(user.id)).map((payment) =>
      paymentView(payment, now),
    );
  }
  @Get('payments/:id') async payment(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return paymentView(await this.billing.payment(user.id, id));
  }
  @Post('payments/:id/check') @HttpCode(200) async check(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return paymentView(await this.billing.refresh(user.id, id));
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
