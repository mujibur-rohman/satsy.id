import { ConfigService } from '@nestjs/config';
import type { Queue } from 'bullmq';
import { WhatsAppPacer } from './whatsapp-pacer.service.js';

/**
 * Stands in for Redis by reproducing what the Lua script does, so the property
 * that matters — concurrent senders queueing behind one another instead of
 * each sleeping independently — is actually asserted rather than assumed.
 */
function fakeRedis() {
  const store = new Map<string, number>();
  const calls: string[][] = [];
  return {
    calls,
    defineCommand: vi.fn(),
    runCommand: vi.fn(async (_name: string, args: unknown[]) => {
      const [clock, hourKey, dayKey, now, gap] = args as [
        string,
        string,
        string,
        number,
        number,
      ];
      calls.push([clock, hourKey, dayKey]);
      let allowed = store.get(clock) ?? 0;
      if (allowed < now) allowed = now;
      store.set(clock, allowed + gap);
      const hourly = (store.get(hourKey) ?? 0) + 1;
      store.set(hourKey, hourly);
      const daily = (store.get(dayKey) ?? 0) + 1;
      store.set(dayKey, daily);
      return [allowed - now, hourly, daily];
    }),
  };
}

function pacer(redis: unknown, channels: Record<string, unknown> = {}) {
  const queue = {
    getBackend: () => ({ client: Promise.resolve(redis) }),
  } as unknown as Queue;
  return new WhatsAppPacer(queue, new ConfigService({ channels }));
}

describe('WhatsAppPacer', () => {
  // Each reserve() reads Date.now() on its own. A millisecond ticking between
  // the concurrent calls turns an expected 1000 into 999, so pin the clock.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-09-12T09:00:00Z'));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('lets the first message through without waiting', async () => {
    const decision = await pacer(fakeRedis()).reserve('satsy');
    expect(decision).not.toBeNull();
    expect(decision!.waitMs).toBe(0);
    expect(decision!.hourly).toBe(1);
    expect(decision!.daily).toBe(1);
  });

  /**
   * The whole reason this lives in Redis. Ten senders must be spread across a
   * growing queue, not all told to wait a single gap and then fire together.
   */
  it('serialises concurrent senders on the same number', async () => {
    const p = pacer(fakeRedis(), {
      whatsappPaceMinMs: 1000,
      whatsappPaceMaxMs: 1000,
    });
    const waits = (
      await Promise.all(
        Array.from({ length: 10 }, () => p.reserve('satsy')),
      )
    ).map((decision) => decision!.waitMs);

    expect(waits).toEqual([0, 1000, 2000, 3000, 4000, 5000, 6000, 7000, 8000, 9000]);
  });

  it('keeps separate clocks per number, ready for the pool', async () => {
    const p = pacer(fakeRedis(), {
      whatsappPaceMinMs: 1000,
      whatsappPaceMaxMs: 1000,
    });
    await p.reserve('number-a');
    expect((await p.reserve('number-b'))!.waitMs).toBe(0);
    expect((await p.reserve('number-a'))!.waitMs).toBe(1000);
  });

  it('draws each gap inside the configured bounds', async () => {
    const redis = fakeRedis();
    const p = pacer(redis, {
      whatsappPaceMinMs: 1000,
      whatsappPaceMaxMs: 4000,
    });
    for (let i = 0; i < 40; i++) await p.reserve('satsy');
    const gaps = redis.runCommand.mock.calls.map(
      (call) => (call[1] as number[])[4],
    );
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(1000);
    expect(Math.max(...gaps)).toBeLessThanOrEqual(4000);
  });

  it('keys the counters by hour and by day', async () => {
    const redis = fakeRedis();
    await pacer(redis).reserve('satsy');
    const [clock, hourKey, dayKey] = redis.calls[0];
    expect(clock).toBe('wa:pace:satsy');
    expect(hourKey).toMatch(/^wa:count:h:satsy:\d{10}$/);
    expect(dayKey).toMatch(/^wa:count:d:satsy:\d{8}$/);
  });

  /**
   * A component that is deliberately incapable of withholding a message must
   * not become the reason a message is withheld.
   */
  it('sends without a gap when Redis is unreachable', async () => {
    const broken = {
      defineCommand: vi.fn(),
      runCommand: vi.fn().mockRejectedValue(new Error('ECONNREFUSED')),
    };
    expect(await pacer(broken).reserve('satsy')).toBeNull();
    expect(await pacer(broken).pace('satsy')).toBeNull();
  });

  it('warns once when the hourly budget is passed, and never withholds', async () => {
    const p = pacer(fakeRedis(), {
      whatsappPaceMinMs: 0,
      whatsappPaceMaxMs: 0,
      whatsappHourlySoftLimit: 3,
    });
    const logger = { warn: vi.fn(), log: vi.fn() };
    Object.defineProperty(p, 'logger', { value: logger });

    for (let i = 0; i < 5; i++) {
      expect(await p.pace('satsy')).not.toBeNull();
    }
    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(logger.warn.mock.calls[0][0]).toContain('this hour');
  });
});
