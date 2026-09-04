import { Test } from '@nestjs/testing';
import { TerminusModule, TypeOrmHealthIndicator } from '@nestjs/terminus';
import { HealthController } from './health.controller.js';

describe('HealthController', () => {
  let controller: HealthController;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [TerminusModule],
      controllers: [HealthController],
    })
      // The real indicator needs a live DataSource. Whether PostgreSQL answers
      // is what the e2e suite covers; here only the wiring is under test.
      .overrideProvider(TypeOrmHealthIndicator)
      .useValue({
        pingCheck: async () => ({ database: { status: 'up' } }),
      })
      .compile();

    controller = moduleRef.get(HealthController);
  });

  it('liveness replies with an ok status and uptime', () => {
    const result = controller.live();

    expect(result.status).toBe('ok');
    expect(result.uptimeSeconds).toBeGreaterThanOrEqual(0);
    expect(Number.isNaN(Date.parse(result.timestamp))).toBe(false);
  });

  it('readiness reports the database and memory indicators', async () => {
    const result = await controller.ready();

    expect(result.status).toBe('ok');
    expect(result.details).toHaveProperty('database');
    expect(result.details).toHaveProperty('memory_heap');
    expect(result.details).toHaveProperty('memory_rss');
  });
});
