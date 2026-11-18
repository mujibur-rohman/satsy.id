import type { ConfigService } from '@nestjs/config';
import type { DataSource } from 'typeorm';
import {
  ChannelLink,
  Subscription,
  User,
} from '../../database/entities/index.js';
import type { DeliveryService } from '../delivery/delivery.service.js';
import { PlanReminderProcessor } from './plan-reminder.processor.js';
import { PlanReminderQueue } from './plan-reminder-queue.service.js';
import type { PlanReminderJob } from './plan-reminder-window.js';
import type { Queue } from 'bullmq';

const now = new Date('2026-09-14T03:00:00Z');
const data: PlanReminderJob = {
  userId: 'u1',
  tier: 'pro',
  expiresAt: '2026-09-17T03:00:00.000Z',
  stage: 'first',
};
function setup(
  overrides: Partial<User> = {},
  links: Partial<ChannelLink>[] = [{ channel: 'telegram' }],
  subscription: Partial<Subscription> | null = null,
) {
  const user = {
    id: 'u1',
    plan: 'pro',
    planExpiresAt: new Date(data.expiresAt),
    primaryChannel: 'telegram',
    timezone: 'Asia/Jakarta',
    locale: 'id-ID',
    accountKind: 'personal',
    deletedAt: null,
    ...overrides,
  } as User;
  const source = {
    getRepository: (entity: unknown) =>
      entity === User
        ? { findOneBy: async () => user }
        : entity === ChannelLink
          ? { findBy: async () => links }
          : { findOneBy: async () => subscription },
  } as unknown as DataSource;
  const delivery = {
    deliver: vi.fn().mockResolvedValue({ channel: 'telegram' }),
  };
  const config = {
    getOrThrow: () => ({ webAppUrl: 'https://satsy.id' }),
  } as unknown as ConfigService;
  return {
    processor: new PlanReminderProcessor(
      source,
      delivery as unknown as DeliveryService,
      config,
    ),
    delivery,
  };
}
describe('PlanReminderProcessor', () => {
  it.each(['telegram', 'whatsapp'] as const)(
    'delivers through the connected %s account without spending energy',
    async (channel) => {
      const { processor, delivery } = setup({ primaryChannel: channel }, [
        { channel },
      ]);
      await processor.send(data, now);
      expect(delivery.deliver).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          channel,
          idempotencyKey: `plan-expiring:u1:${Date.parse(data.expiresAt)}:first`,
          text: expect.stringContaining('3 hari lagi'),
        }),
      );
    },
  );
  it('uses an available connector when the preference is no longer linked', async () => {
    const { processor, delivery } = setup({ primaryChannel: 'whatsapp' }, [
      { channel: 'telegram' },
    ]);
    await processor.send(data, now);
    expect(delivery.deliver).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ channel: 'telegram' }),
    );
  });
  it('skips deleted accounts, renewals and old-day retries', async () => {
    for (const overrides of [
      { deletedAt: now },
      { planExpiresAt: new Date('2026-10-17T03:00:00Z') },
      { accountKind: 'group' as const },
    ]) {
      const { processor, delivery } = setup(overrides);
      await processor.send(data, now);
      expect(delivery.deliver).not.toHaveBeenCalled();
    }
    const { processor, delivery } = setup();
    await processor.send(data, new Date('2026-09-15T03:00:00Z'));
    expect(delivery.deliver).not.toHaveBeenCalled();
  });
  it('does not require a connector for the separately queued email', async () => {
    const { processor, delivery } = setup({}, []);
    await processor.send(data, now);
    expect(delivery.deliver).not.toHaveBeenCalled();
  });
  it('sends H0 after a real ended subscription downgraded the account', async () => {
    const expiry = '2026-09-13T17:00:00.000Z';
    const { processor, delivery } = setup(
      { plan: 'free', planExpiresAt: null },
      [{ channel: 'telegram' }],
      { plan: 'pro_monthly', currentPeriodEnd: new Date(expiry) },
    );
    await processor.send(
      { ...data, expiresAt: expiry, stage: 'expiry-day' },
      now,
    );
    expect(delivery.deliver).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ text: expect.stringContaining('hari ini') }),
    );
  });
  it('lets connector failures reach the queue for retry', async () => {
    const { processor, delivery } = setup();
    delivery.deliver.mockRejectedValueOnce(new Error('connector offline'));
    await expect(processor.send(data, now)).rejects.toThrow(
      'connector offline',
    );
  });
});
describe('PlanReminderQueue', () => {
  it('retains completed jobs under the same key across sweeps and retries failed jobs', async () => {
    const retry = vi.fn();
    const add = vi
      .fn()
      .mockResolvedValue({ isFailed: async () => false, retry });
    const queue = new PlanReminderQueue({ add } as unknown as Queue);
    await queue.enqueue(data);
    await queue.enqueue(data);
    expect(add.mock.calls[0][2]).toMatchObject({
      jobId: add.mock.calls[1][2].jobId,
      removeOnComplete: { age: 120 * 86400 },
      attempts: 5,
    });
    expect(retry).not.toHaveBeenCalled();
    add.mockResolvedValueOnce({ isFailed: async () => true, retry });
    await queue.enqueue(data);
    expect(retry).toHaveBeenCalledOnce();
  });
});
