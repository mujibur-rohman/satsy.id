import { createHash } from 'node:crypto';
import type { ConfigService } from '@nestjs/config';
import type { CalendarConnection } from '../../database/entities/index.js';
import type { CalendarConnectionsRepository } from './calendar-connections.repository.js';
import type { CalendarQueue } from './calendar-queue.service.js';
import { CalendarService } from './calendar.service.js';
import type { CalendarSyncRepository } from './calendar-sync.repository.js';
import type { CalendarTokenService } from './calendar-token.service.js';
import type { CalendarOutboundService } from './calendar-outbound.service.js';
import type { GoogleCalendarOAuthService } from './google-calendar-oauth.service.js';
import type { SessionService } from '../auth/session.service.js';
import type { MailQueue } from '../mail/mail-queue.service.js';
import type { UsersRepository } from '../users/users.repository.js';

function serviceWith(connection: Partial<CalendarConnection> | null) {
  const connections = {
    findByWatchChannel: vi.fn().mockResolvedValue(connection),
  } as unknown as CalendarConnectionsRepository;
  const queue = {
    enqueueSync: vi.fn().mockResolvedValue(undefined),
  } as unknown as CalendarQueue;
  const config = {
    getOrThrow: (key: string) =>
      key === 'session'
        ? { webAppUrl: 'http://localhost:3000' }
        : { calendarWebhookUrl: 'https://example.com/calendar/webhook' },
  } as unknown as ConfigService;

  return {
    queue,
    service: new CalendarService(
      connections,
      {} as GoogleCalendarOAuthService,
      {} as CalendarTokenService,
      {} as SessionService,
      {} as UsersRepository,
      {} as CalendarSyncRepository,
      {} as CalendarOutboundService,
      queue,
      {} as MailQueue,
      config,
    ),
  };
}

describe('Calendar webhook validation', () => {
  const token = 'opaque-google-channel-token';
  const tokenHash = createHash('sha256').update(token).digest('hex');

  it('queues sync only when channel, resource and secret token all match', async () => {
    const { service, queue } = serviceWith({
      userId: 'user-1',
      watchResourceId: 'resource-1',
      watchTokenHash: tokenHash,
    });

    await expect(
      service.receiveNotification('channel-1', 'resource-1', token),
    ).resolves.toBe(true);
    expect(queue.enqueueSync).toHaveBeenCalledWith('user-1');
  });

  it('acknowledges an invalid secret without queueing work', async () => {
    const { service, queue } = serviceWith({
      userId: 'user-1',
      watchResourceId: 'resource-1',
      watchTokenHash: tokenHash,
    });

    await expect(
      service.receiveNotification('channel-1', 'resource-1', 'wrong-token'),
    ).resolves.toBe(false);
    expect(queue.enqueueSync).not.toHaveBeenCalled();
  });

  it('does not reveal whether an unknown channel exists', async () => {
    const { service, queue } = serviceWith(null);

    await expect(
      service.receiveNotification('unknown', 'resource-1', token),
    ).resolves.toBe(false);
    expect(queue.enqueueSync).not.toHaveBeenCalled();
  });
});
