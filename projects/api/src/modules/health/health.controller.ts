import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  HealthCheck,
  HealthCheckService,
  MemoryHealthIndicator,
  TypeOrmHealthIndicator,
  type HealthCheckResult,
} from '@nestjs/terminus';
import { Public } from '../auth/decorators/public.decorator.js';
import { LivenessDto } from './dto/liveness.dto.js';

const MAX_HEAP_BYTES = 512 * 1024 * 1024;
const MAX_RSS_BYTES = 1024 * 1024 * 1024;
const DB_PING_TIMEOUT_MS = 1500;

// Probes are called by the load balancer, which has no session.
@Public()
@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly memory: MemoryHealthIndicator,
    private readonly database: TypeOrmHealthIndicator,
  ) {}

  @Get('live')
  @ApiOperation({ summary: 'Liveness probe — the process is still running' })
  @ApiOkResponse({ type: LivenessDto })
  live(): LivenessDto {
    return {
      status: 'ok',
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    };
  }

  @Get('ready')
  @HealthCheck()
  @ApiOperation({
    summary: 'Readiness probe — dependencies are ready to serve',
  })
  ready(): Promise<HealthCheckResult> {
    return this.health.check([
      // An API that cannot reach PostgreSQL has nothing to serve, so this is
      // the check that decides whether the instance takes traffic.
      () =>
        this.database.pingCheck('database', { timeout: DB_PING_TIMEOUT_MS }),
      () => this.memory.checkHeap('memory_heap', MAX_HEAP_BYTES),
      () => this.memory.checkRSS('memory_rss', MAX_RSS_BYTES),
    ]);
  }
}
