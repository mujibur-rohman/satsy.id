import { Module } from '@nestjs/common';
import { EnergyController } from './energy.controller.js';
import { EnergyService } from './energy.service.js';
import { PlanAccountService } from './plan-account.service.js';

@Module({
  providers: [EnergyService, PlanAccountService],
  controllers: [EnergyController],
  exports: [EnergyService, PlanAccountService],
})
export class EnergyModule {}
