import type { ConfigService } from '@nestjs/config';
import type { DataSource } from 'typeorm';
import { Subscription, type User } from '../../database/entities/index.js';
import type { MailQueue } from '../mail/mail-queue.service.js';
import type { PlanReminderQueue } from './plan-reminder-queue.service.js';
import { PlanReminderService } from './plan-reminder.service.js';
import { reminderStage } from './plan-reminder-window.js';

const now = new Date('2026-09-14T03:00:00Z');
const user = (overrides: Partial<User> = {}) =>
  ({
    id: 'user-1',
    email: 'rina@example.test',
    displayName: 'Rina',
    timezone: 'Asia/Jakarta',
    plan: 'pro',
    planCanceledAt: null,
    accountKind: 'personal',
    ...overrides,
  }) as User;
function setup(users: User[], ended: Partial<Subscription>[] = []) {
  const source = {
    getRepository: (entity: unknown) => ({
      createQueryBuilder: () => ({
        where() {
          return this;
        },
        andWhere() {
          return this;
        },
        innerJoinAndSelect() {
          return this;
        },
        getMany: async () => (entity === Subscription ? ended : users),
      }),
    }),
  } as unknown as DataSource;
  const mail = { enqueueOnce: vi.fn().mockResolvedValue(true) };
  const chat = { enqueue: vi.fn().mockResolvedValue(undefined) };
  const config = {
    getOrThrow: () => ({ webAppUrl: 'https://satsy.id' }),
  } as unknown as ConfigService;
  return {
    service: new PlanReminderService(
      source,
      mail as unknown as MailQueue,
      config,
      chat as unknown as PlanReminderQueue,
    ),
    mail,
    chat,
  };
}

describe('PlanReminderService', () => {
  it('queues both required email and connector reminder on H-3', async () => {
    const expiresAt = new Date('2026-09-17T03:00:00Z');
    const { service, mail, chat } = setup([user({ planExpiresAt: expiresAt })]);
    await service.sweep(now);
    expect(mail.enqueueOnce).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'rina@example.test',
        subject: 'Satsy Pro kamu berakhir 3 hari lagi',
      }),
      `plan-expiring:user-1:${expiresAt.getTime()}:first`,
    );
    expect(chat.enqueue).toHaveBeenCalledWith({
      userId: 'user-1',
      tier: 'pro',
      expiresAt: expiresAt.toISOString(),
      stage: 'first',
    });
  });
  it('uses the local calendar date for H0 instead of a rolling 24-hour window', async () => {
    const expiresAt = new Date('2026-09-14T16:30:00Z');
    const { service, mail, chat } = setup([
      user({ plan: 'max', planExpiresAt: expiresAt }),
    ]);
    await service.sweep(now);
    expect(mail.enqueueOnce).toHaveBeenCalledWith(
      expect.objectContaining({ subject: 'Satsy Max kamu berakhir hari ini' }),
      `plan-expiring:user-1:${expiresAt.getTime()}:expiry-day`,
    );
    expect(chat.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ stage: 'expiry-day' }),
    );
    expect(
      reminderStage(new Date('2026-09-14T20:00:00Z'), now, 'Asia/Jakarta'),
    ).toBeNull(); // Tomorrow locally.
    expect(
      reminderStage(new Date('2026-09-16T20:00:00Z'), now, 'Asia/Jakarta'),
    ).toBe('first');
    expect(
      reminderStage(
        new Date('2026-09-17T03:00:00Z'),
        now,
        'America/Los_Angeles',
      ),
    ).toBe('first');
  });
  it('does not send early on H-2 or H-1, or late after the expiry date', async () => {
    for (const date of [
      '2026-09-16T03:00:00Z',
      '2026-09-15T03:00:00Z',
      '2026-09-13T03:00:00Z',
    ]) {
      const { service, mail, chat } = setup([
        user({ planExpiresAt: new Date(date) }),
      ]);
      await service.sweep(now);
      expect(mail.enqueueOnce).not.toHaveBeenCalled();
      expect(chat.enqueue).not.toHaveBeenCalled();
    }
  });
  it('reminds a cancelled subscription without claiming it has a grace period', async () => {
    const { service, mail } = setup([
      user({
        planExpiresAt: new Date('2026-09-17T03:00:00Z'),
        planCanceledAt: now,
      }),
    ]);
    await service.sweep(now);
    expect(mail.enqueueOnce).toHaveBeenCalled();
    expect(mail.enqueueOnce.mock.calls[0][0].text).not.toContain(
      'masa tenggang',
    );
  });
  it('recovers H0 after a midnight expiry has already downgraded the account', async () => {
    const expiresAt = new Date('2026-09-13T17:00:00Z');
    const { service, mail, chat } = setup(
      [],
      [
        {
          user: user({ plan: 'free', planExpiresAt: null }),
          plan: 'small_monthly',
          currentPeriodEnd: expiresAt,
        },
      ],
    );
    await service.sweep(now);
    expect(mail.enqueueOnce).toHaveBeenCalledWith(
      expect.objectContaining({
        subject: 'Satsy Small kamu berakhir hari ini',
      }),
      expect.stringContaining(':expiry-day'),
    );
    expect(chat.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ tier: 'small', stage: 'expiry-day' }),
    );
  });
  it('queues email even when the chat queue is down, and chat when the mail queue is down', async () => {
    const { service, mail, chat } = setup([
      user({ planExpiresAt: new Date('2026-09-17T03:00:00Z') }),
    ]);
    chat.enqueue.mockRejectedValueOnce(new Error('chat unavailable'));
    await service.sweep(now);
    expect(mail.enqueueOnce).toHaveBeenCalledTimes(1);
    mail.enqueueOnce.mockRejectedValueOnce(new Error('mail unavailable'));
    await service.sweep(now);
    expect(chat.enqueue).toHaveBeenCalledTimes(2);
  });
});
