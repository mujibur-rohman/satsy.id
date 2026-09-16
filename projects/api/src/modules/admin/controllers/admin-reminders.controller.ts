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
import { ReasonDto } from '../dto/admin-query.dto.js';
import { AdminAuditService } from '../services/admin-audit.service.js';
import { AdminCacheService } from '../services/admin-cache.service.js';
import { AdminRemindersService } from '../services/admin-reminders.service.js';

@AdminOnly()
@Controller('admin/reminders')
export class AdminRemindersController {
  constructor(
    private readonly reminders: AdminRemindersService,
    private readonly audit: AdminAuditService,
    private readonly cache: AdminCacheService,
  ) {}

  @Get('summary')
  summary() {
    return this.cache.wrap('reminders:summary', 30, () =>
      this.reminders.summary(),
    );
  }

  @Get('missed')
  missed(
    @Query('limit', new DefaultValuePipe(100), ParseIntPipe) limit: number,
  ) {
    return this.reminders.missed(Math.min(limit, 200));
  }

  @Post(':itemId/redeliver')
  async redeliver(
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() body: ReasonDto,
    @AdminActor() actor: string,
    @Ip() ip: string,
  ) {
    await this.audit.record({
      actor,
      action: 'admin_action',
      target: `item:${itemId}`,
      metadata: { op: 'redeliver_reminder', reason: body.reason },
      ipAddress: ip,
    });
    await this.reminders.redeliver(itemId);

    return { ok: true };
  }
}
