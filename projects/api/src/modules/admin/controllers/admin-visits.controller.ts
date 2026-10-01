import { Controller, Get, Query } from '@nestjs/common';
import { IsIn } from 'class-validator';
import {
  VisitsService,
  type VisitPeriod,
} from '../../visits/visits.service.js';
import { AdminOnly } from '../decorators/admin-only.decorator.js';

class VisitReportQueryDto {
  @IsIn(['day', 'week', 'month'])
  period: VisitPeriod = 'day';
}

@AdminOnly()
@Controller('admin/visits')
export class AdminVisitsController {
  constructor(private readonly visits: VisitsService) {}

  @Get()
  report(@Query() query: VisitReportQueryDto) {
    return this.visits.report(query.period);
  }
}
