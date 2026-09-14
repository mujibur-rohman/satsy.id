import type { ConfigService } from '@nestjs/config';
import type { DataSource } from 'typeorm';
import type { User } from '../../database/entities/index.js';
import type { MailQueue } from '../mail/mail-queue.service.js';
import { PlanReminderService } from './plan-reminder.service.js';

const now = new Date('2026-09-14T03:00:00.000Z');

function setup(users: Partial<User>[]) {
  const source = {
    getRepository: () => ({
      createQueryBuilder: () => ({
        where() {
          return this;
        },
        andWhere() {
          return this;
        },
        getMany: async () => users,
      }),
    }),
  } as unknown as DataSource;
  const mail = {
    enqueueOnce: vi.fn().mockResolvedValue(true),
  } as unknown as MailQueue;
  const config = {
    getOrThrow: () => ({ webAppUrl: 'https://satsy.id' }),
  } as unknown as ConfigService;

  return { service: new PlanReminderService(source, mail, config), mail };
}

const user = (overrides: Partial<User>): Partial<User> => ({
  id: 'user-1',
  email: 'rina@example.test',
  displayName: 'Rina',
  timezone: 'Asia/Jakarta',
  plan: 'pro',
  planCanceledAt: null,
  ...overrides,
});

describe('PlanReminderService', () => {
  it('sends the first reminder three days out, keyed by the expiry it is about', async () => {
    const expiresAt = new Date('2026-09-17T03:00:00.000Z');
    const { service, mail } = setup([user({ planExpiresAt: expiresAt })]);

    await service.sweep(now);

    expect(mail.enqueueOnce).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'rina@example.test',
        subject: 'Satsy Pro kamu berakhir 3 hari lagi',
      }),
      `plan-expiring:user-1:${expiresAt.getTime()}:first`,
    );
  });

  it('sends a second, separately keyed reminder on the last day', async () => {
    const expiresAt = new Date('2026-09-14T20:00:00.000Z');
    const { service, mail } = setup([user({ plan: 'max', planExpiresAt: expiresAt })]);

    await service.sweep(now);

    expect(mail.enqueueOnce).toHaveBeenCalledWith(
      expect.objectContaining({ subject: 'Satsy Max kamu berakhir besok' }),
      `plan-expiring:user-1:${expiresAt.getTime()}:last`,
    );
  });

  it('leaves a cancelled plan alone: the cancellation email already gave the date', async () => {
    const { service, mail } = setup([
      user({
        planExpiresAt: new Date('2026-09-16T03:00:00.000Z'),
        planCanceledAt: new Date('2026-09-01T03:00:00.000Z'),
      }),
    ]);

    await service.sweep(now);

    expect(mail.enqueueOnce).not.toHaveBeenCalled();
  });

  it('tells a trial user when the trial ends', async () => {
    const expiresAt = new Date('2026-09-17T03:00:00.000Z');
    const { service, mail } = setup([user({ plan: 'trial', planExpiresAt: expiresAt })]);

    await service.sweep(now);

    expect(mail.enqueueOnce).toHaveBeenCalledWith(
      expect.objectContaining({ subject: 'Trial Satsy Pro kamu selesai 3 hari lagi' }),
      `trial-ending:user-1:${expiresAt.getTime()}`,
    );
  });

  it('keeps going past a user whose email could not be queued', async () => {
    const { service, mail } = setup([
      user({ id: 'user-1', planExpiresAt: new Date('2026-09-16T03:00:00.000Z') }),
      user({ id: 'user-2', planExpiresAt: new Date('2026-09-16T03:00:00.000Z') }),
    ]);
    vi.mocked(mail.enqueueOnce).mockRejectedValueOnce(new Error('redis down'));

    await service.sweep(now);

    expect(mail.enqueueOnce).toHaveBeenCalledTimes(2);
  });
});
