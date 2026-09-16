import { Controller, Get } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { User } from '../../database/entities/index.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { EnergyService, type EnergySummary } from './energy.service.js';

@ApiTags('energy')
@ApiCookieAuth('session')
@Controller('energy')
export class EnergyController {
  constructor(private readonly energy: EnergyService) {}

  @Get()
  @ApiOperation({
    summary: "This month's energy: allowance, spent, and refill date",
  })
  get(@CurrentUser() user: User): Promise<EnergySummary> {
    return this.energy.summary(user);
  }
}
