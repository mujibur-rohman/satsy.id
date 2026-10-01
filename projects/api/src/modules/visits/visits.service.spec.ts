import { describe, expect, it, vi } from 'vitest';
import { VisitsService } from './visits.service.js';
import { VisitIngestGuard } from './visits.controller.js';
import type { ConfigService } from '@nestjs/config';
import type { DataSource } from 'typeorm';
import type { ExecutionContext } from '@nestjs/common';

const key = 'visit-secret-'.repeat(4);
const config = {
  getOrThrow: () => ({ ingestKey: key }),
} as unknown as ConfigService;

describe('landing visits', () => {
  it('stores only a stable hash of the anonymous visitor ID', async () => {
    const query = vi.fn().mockResolvedValue([]);
    const service = new VisitsService(
      { query } as unknown as DataSource,
      config,
    );
    const visitorId = '10992662-7035-489b-a9a6-329c0b81c58c';

    await service.record(visitorId);
    await service.record(visitorId);

    const hash = query.mock.calls[0][1][0] as string;
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toContain(visitorId);
    expect(query.mock.calls[1][1][0]).toBe(hash);
  });

  it('counts unique browsers across the whole range separately from each bucket', async () => {
    const query = vi
      .fn()
      .mockResolvedValueOnce([
        { periodStart: '2026-09-30', visits: '3', uniqueVisitors: '2' },
        { periodStart: '2026-10-01', visits: '4', uniqueVisitors: '2' },
      ])
      .mockResolvedValueOnce([{ uniqueVisitors: '3' }]);
    const service = new VisitsService(
      { query } as unknown as DataSource,
      config,
    );

    const report = await service.report('day');

    expect(report.rows.map((row) => row.repeatVisits)).toEqual([1, 2]);
    expect(report.totals).toEqual({
      visits: 7,
      uniqueVisitors: 3,
      repeatVisits: 4,
    });
    expect(query.mock.calls[0][1]).toEqual(['day', 30, '1 day']);
    expect(query.mock.calls[1][1]).toEqual([
      '2026-09-30',
      '2026-10-01',
      '1 day',
    ]);
  });

  it.each([
    ['week', 12, '1 week'],
    ['month', 12, '1 month'],
  ] as const)('uses %s buckets in WIB', async (period, buckets, interval) => {
    const query = vi
      .fn()
      .mockResolvedValueOnce([
        { periodStart: '2026-10-01', visits: '0', uniqueVisitors: '0' },
      ])
      .mockResolvedValueOnce([{ uniqueVisitors: '0' }]);
    const service = new VisitsService(
      { query } as unknown as DataSource,
      config,
    );
    await service.report(period);
    expect(query.mock.calls[0][1]).toEqual([period, buckets, interval]);
    expect(query.mock.calls[0][0]).toContain('Asia/Jakarta');
  });

  it('rejects requests without the separate ingestion key', () => {
    const guard = new VisitIngestGuard(config);
    const context = (supplied?: string) =>
      ({
        switchToHttp: () => ({ getRequest: () => ({ get: () => supplied }) }),
      }) as unknown as ExecutionContext;

    expect(() => guard.canActivate(context())).toThrow();
    expect(() => guard.canActivate(context('wrong-key'))).toThrow();
    expect(guard.canActivate(context(key))).toBe(true);
  });
});
