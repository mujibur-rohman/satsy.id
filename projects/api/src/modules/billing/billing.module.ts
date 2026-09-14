import { Module } from '@nestjs/common';
import { MailModule } from '../mail/mail.module.js';
import { UsageModule } from '../usage/usage.module.js';
import { BillingController } from './billing.controller.js';
import { BillingService } from './billing.service.js';
import { TripayGateway } from './tripay.gateway.js';
import { PaymentGateway } from './payment-gateway.js';
@Module({
  imports: [UsageModule, MailModule],
  controllers: [BillingController],
  providers: [
    BillingService,
    { provide: PaymentGateway, useClass: TripayGateway },
  ],
  exports: [BillingService],
})
export class BillingModule {}
