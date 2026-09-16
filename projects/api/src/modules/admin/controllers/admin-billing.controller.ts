import {
  Body,
  Controller,
  DefaultValuePipe,
  Get,
  Ip,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { AdminActor } from '../decorators/admin-actor.decorator.js';
import { AdminOnly } from '../decorators/admin-only.decorator.js';
import {
  AiCostQueryDto,
  AuditFilterDto,
  PaymentFilterDto,
  RangeQueryDto,
  ReasonDto,
} from '../dto/admin-query.dto.js';
import { AdminAiService } from '../services/admin-ai.service.js';
import { AdminAuditLogService } from '../services/admin-audit-log.service.js';
import { AdminBillingService } from '../services/admin-billing.service.js';
import { AdminCacheService } from '../services/admin-cache.service.js';

@AdminOnly()
@Controller('admin/billing')
export class AdminBillingController {
  constructor(
    private readonly billing: AdminBillingService,
    private readonly cache: AdminCacheService,
  ) {}

  @Get('summary')
  summary() {
    return this.cache.wrap('billing:summary', 60, () => this.billing.summary());
  }

  @Get('payments')
  payments(@Query() filter: PaymentFilterDto) {
    return this.billing.payments(filter);
  }

  @Get('anomalies')
  anomalies() {
    return this.billing.anomalies();
  }

  @Post('payments/:id/recheck')
  recheck(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ReasonDto,
    @AdminActor() actor: string,
    @Ip() ip: string,
  ) {
    return this.billing.recheck(id, body.reason, actor, ip);
  }
}

@AdminOnly()
@Controller('admin/ai')
export class AdminAiController {
  constructor(
    private readonly ai: AdminAiService,
    private readonly cache: AdminCacheService,
  ) {}

  @Get('cost')
  cost(@Query() query: AiCostQueryDto) {
    return this.cache.wrap(
      'ai:cost',
      60,
      () => this.ai.cost(query, query.groupBy),
      query,
    );
  }

  @Get('top-users')
  topUsers(
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit: number,
  ) {
    return this.cache.wrap('ai:top-users', 60, () =>
      this.ai.topUsers(Math.min(limit, 100)),
    );
  }

  @Get('agent')
  agent(@Query() query: RangeQueryDto) {
    return this.cache.wrap('ai:agent', 30, () => this.ai.agent(query), query);
  }
}

@AdminOnly()
@Controller('admin/audit')
export class AdminAuditController {
  constructor(private readonly audit: AdminAuditLogService) {}

  @Get()
  list(@Query() filter: AuditFilterDto) {
    return this.audit.list(filter);
  }

  @Get('summary')
  summary() {
    return this.audit.summary();
  }
}
