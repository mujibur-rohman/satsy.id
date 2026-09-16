import { Controller, Get } from '@nestjs/common';
import { AdminOnly } from '../decorators/admin-only.decorator.js';
import { AdminCacheService } from '../services/admin-cache.service.js';
import { AdminOverviewService } from '../services/admin-overview.service.js';
import { AdminSystemService } from '../services/admin-system.service.js';

/** The overview polls every 15 seconds; a minute of staleness is invisible on it. */
const OVERVIEW_TTL_SECONDS = 30;

@AdminOnly()
@Controller('admin/overview')
export class AdminOverviewController {
  constructor(
    private readonly overview: AdminOverviewService,
    private readonly cache: AdminCacheService,
  ) {}

  @Get()
  get() {
    return this.cache.wrap('overview', OVERVIEW_TTL_SECONDS, () =>
      this.overview.build(),
    );
  }
}

@AdminOnly()
@Controller('admin/system')
export class AdminSystemController {
  constructor(
    private readonly system: AdminSystemService,
    private readonly cache: AdminCacheService,
  ) {}

  /** Not cached: a heartbeat read from a 30-second cache is a heartbeat 30 seconds late. */
  @Get('processes')
  processes() {
    return this.system.processes();
  }

  @Get('database')
  database() {
    return this.cache.wrap('system:database', 60, () => this.system.database());
  }

  @Get('redis')
  redis() {
    return this.system.redisInfo();
  }

  @Get('backup')
  backup() {
    return this.system.backup();
  }

  @Get('config')
  config() {
    return this.system.runtimeConfig();
  }
}
