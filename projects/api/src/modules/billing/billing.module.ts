import { Module } from '@nestjs/common';
import { UsageModule } from '../usage/usage.module.js';
import { BillingController } from './billing.controller.js';
import { BillingService } from './billing.service.js';
import { MidtransGateway } from './midtrans.gateway.js';
import { PaymentGateway } from './payment-gateway.js';
@Module({imports:[UsageModule],controllers:[BillingController],providers:[BillingService,{provide:PaymentGateway,useClass:MidtransGateway}],exports:[BillingService]})
export class BillingModule {}
