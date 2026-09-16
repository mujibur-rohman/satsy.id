import { Module } from '@nestjs/common';
import { MailModule } from '../mail/mail.module.js';
import { EnergyModule } from '../energy/energy.module.js';
import { BillingController } from './billing.controller.js';
import { BillingService } from './billing.service.js';
import { TripayGateway } from './tripay.gateway.js';
import { PaymentGateway } from './payment-gateway.js';
@Module({
  imports: [EnergyModule, MailModule],
  controllers: [BillingController],
  providers: [
    BillingService,
    { provide: PaymentGateway, useClass: TripayGateway },
  ],
  exports: [BillingService],
})
export class BillingModule {}
