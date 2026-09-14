import type { ConfigService } from '@nestjs/config';
import type { Queue } from 'bullmq';
import type { DataSource } from 'typeorm';
import type { MailQueue } from '../../mail/mail-queue.service.js';
import type { ChannelRegistry } from '../channel-registry.js';
import {
  OUTAGE_NOTICE_AFTER_MS,
  WhatsAppOutageService,
} from './whatsapp-outage.service.js';

function setup() {
  const store = new Map<string, string>();
  const redis = {
    get: vi.fn(async (key: string) => store.get(key) ?? null),
    set: vi.fn(async (key: string, value: string | number) => {
      store.set(key, String(value));
      return 'OK';
    }),
    del: vi.fn(async (key: string) => Number(store.delete(key))),
  };
  const health = vi.fn();
  const channels = {
    get: () => ({ health }),
  } as unknown as ChannelRegistry;
  const source = {
    getRepository: () => ({
      createQueryBuilder: () => ({
        innerJoin() {
          return this;
        },
        where() {
          return this;
        },
        andWhere() {
          return this;
        },
        getMany: async () => [
          { id: 'user-1', email: 'rina@example.test', displayName: 'Rina', timezone: 'Asia/Jakarta' },
        ],
      }),
    }),
  } as unknown as DataSource;
  const mail = {
    enqueueOnce: vi.fn().mockResolvedValue(true),
  } as unknown as MailQueue;
  const queue = {
    getBackend: () => ({ client: Promise.resolve(redis) }),
  } as unknown as Queue;
  const config = {
    getOrThrow: (key: string) =>
      key === 'channels' ? { wahaApiKey: 'key' } : { webAppUrl: 'https://satsy.id' },
  } as unknown as ConfigService;

  return {
    service: new WhatsAppOutageService(channels, source, mail, queue, config),
    health,
    mail,
  };
}

const at = (minutes: number) => new Date(Date.UTC(2026, 8, 14, 3, minutes));

describe('WhatsAppOutageService', () => {
  it('emails WhatsApp users once a paired session has been lost for 15 minutes', async () => {
    const { service, health, mail } = setup();

    health.mockResolvedValueOnce({ channel: 'whatsapp', connected: true, detail: 'WORKING' });
    await service.check(at(0));
    health.mockResolvedValue({ channel: 'whatsapp', connected: false, detail: 'SCAN_QR_CODE' });
    await expect(service.check(at(5))).resolves.toBe(0);
    await expect(service.check(at(10))).resolves.toBe(0);
    await expect(service.check(at(20))).resolves.toBe(1);

    expect(mail.enqueueOnce).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'rina@example.test',
        subject: 'WhatsApp Satsy sedang tidak bisa dihubungi',
      }),
      `whatsapp-disconnected:user-1:${at(5).getTime()}`,
    );
    expect(at(20).getTime() - at(5).getTime()).toBeGreaterThanOrEqual(OUTAGE_NOTICE_AFTER_MS);
  });

  it('treats a session that was never paired as setup, not an outage', async () => {
    const { service, health, mail } = setup();
    health.mockResolvedValue({ channel: 'whatsapp', connected: false, detail: 'SCAN_QR_CODE' });

    await service.check(at(0));
    await service.check(at(30));

    expect(mail.enqueueOnce).not.toHaveBeenCalled();
  });

  it('does not blame the number when it is our WAHA container that is down', async () => {
    const { service, health, mail } = setup();
    health.mockResolvedValueOnce({ channel: 'whatsapp', connected: true, detail: 'WORKING' });
    await service.check(at(0));
    health.mockResolvedValue({ channel: 'whatsapp', connected: false, detail: 'WAHA unavailable' });

    await service.check(at(5));
    await service.check(at(40));

    expect(mail.enqueueOnce).not.toHaveBeenCalled();
  });

  it('starts the 15 minutes again when the session recovers in between', async () => {
    const { service, health, mail } = setup();
    const lost = { channel: 'whatsapp', connected: false, detail: 'FAILED' };
    const working = { channel: 'whatsapp', connected: true, detail: 'WORKING' };

    health
      .mockResolvedValueOnce(working)
      .mockResolvedValueOnce(lost)
      .mockResolvedValueOnce(working)
      .mockResolvedValueOnce(lost)
      .mockResolvedValueOnce(lost);
    await service.check(at(0));
    await service.check(at(5));
    await service.check(at(10));
    await service.check(at(15));
    await service.check(at(25));

    expect(mail.enqueueOnce).not.toHaveBeenCalled();
  });
});
