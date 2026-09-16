import { Body, Controller, Get, Ip, Post } from '@nestjs/common';
import { AdminActor } from '../decorators/admin-actor.decorator.js';
import { AdminOnly } from '../decorators/admin-only.decorator.js';
import { ReasonDto } from '../dto/admin-query.dto.js';
import { AdminAuditService } from '../services/admin-audit.service.js';
import { AdminCacheService } from '../services/admin-cache.service.js';
import { AdminCalendarService } from '../services/admin-calendar.service.js';
import { AdminChannelsService } from '../services/admin-channels.service.js';
import { AdminStorageService } from '../services/admin-storage.service.js';

@AdminOnly()
@Controller('admin/channels')
export class AdminChannelsController {
  constructor(
    private readonly channels: AdminChannelsService,
    private readonly audit: AdminAuditService,
  ) {}

  @Get('telegram')
  telegram() {
    return this.channels.telegram();
  }

  @Get('whatsapp')
  whatsapp() {
    return this.channels.whatsapp();
  }

  /** Base64 rather than an image response, so the SPA can render it inline. */
  @Get('whatsapp/qr')
  qr() {
    return this.channels.whatsappQr();
  }

  @Post('whatsapp/restart')
  async restart(
    @Body() body: ReasonDto,
    @AdminActor() actor: string,
    @Ip() ip: string,
  ) {
    await this.audit.record({
      actor,
      action: 'admin_action',
      target: 'channel:whatsapp',
      metadata: { op: 'restart_waha_session', reason: body.reason },
      ipAddress: ip,
    });
    await this.channels.restartWhatsapp();

    return { ok: true };
  }
}

@AdminOnly()
@Controller('admin/storage')
export class AdminStorageController {
  constructor(
    private readonly storage: AdminStorageService,
    private readonly cache: AdminCacheService,
  ) {}

  @Get('summary')
  summary() {
    return this.cache.wrap('storage:summary', 60, () => this.storage.summary());
  }

  @Get('purge-schedule')
  purgeSchedule() {
    return this.storage.purgeSchedule();
  }
}

@AdminOnly()
@Controller('admin/calendar')
export class AdminCalendarController {
  constructor(
    private readonly calendar: AdminCalendarService,
    private readonly cache: AdminCacheService,
  ) {}

  @Get('summary')
  summary() {
    return this.cache.wrap('calendar:summary', 60, () =>
      this.calendar.summary(),
    );
  }
}
