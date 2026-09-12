import { ConfigService } from '@nestjs/config';
import type { User } from '../../database/entities/index.js';
import type { MessagesRepository } from '../messages/messages.repository.js';
import type { UsersRepository } from '../users/users.repository.js';
import { InactivityPolicy } from './inactivity.policy.js';

const DAY = 86_400_000;
const NOW = new Date('2026-09-12T10:00:00Z');

function policy(lastInbound: Date | null, days = 30) {
  const setRemindersPausedAt = vi.fn().mockResolvedValue(undefined);
  const lastInboundAt = vi.fn().mockResolvedValue(lastInbound);
  return {
    setRemindersPausedAt,
    lastInboundAt,
    policy: new InactivityPolicy(
      { lastInboundAt } as unknown as MessagesRepository,
      { setRemindersPausedAt } as unknown as UsersRepository,
      new ConfigService({ channels: { reminderInactivityDays: days } }),
    ),
  };
}

function user(extra: Partial<User> = {}): User {
  return {
    id: 'user-1',
    primaryChannel: 'whatsapp',
    remindersPausedAt: null,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    ...extra,
  } as User;
}

describe('InactivityPolicy', () => {
  it('keeps sending while the user has spoken inside the window', async () => {
    const { policy: p } = policy(new Date(NOW.getTime() - 29 * DAY));
    expect(await p.gate(user(), NOW)).toBe('send');
  });

  it('pauses once the silence passes the threshold', async () => {
    const { policy: p } = policy(new Date(NOW.getTime() - 31 * DAY));
    expect(await p.gate(user(), NOW)).toBe('pause-now');
  });

  /**
   * The boundary is the difference between a monthly-biller being paused every
   * cycle and never being paused at all, so it is pinned rather than implied.
   */
  it('treats exactly the threshold as still active', async () => {
    const { policy: p } = policy(new Date(NOW.getTime() - 30 * DAY));
    expect(await p.gate(user(), NOW)).toBe('send');
  });

  it('reports an already-paused account without querying messages', async () => {
    const { policy: p, lastInboundAt } = policy(null);
    expect(await p.gate(user({ remindersPausedAt: NOW }), NOW)).toBe(
      'already-paused',
    );
    expect(lastInboundAt).not.toHaveBeenCalled();
  });

  /**
   * The rule exists to protect a pool number's reply rate. Telegram has no
   * number at stake, so pausing there would cost the user their reminders and
   * buy nothing.
   */
  it('never pauses a Telegram account, however long the silence', async () => {
    const { policy: p, lastInboundAt } = policy(new Date(0));
    expect(await p.gate(user({ primaryChannel: 'telegram' }), NOW)).toBe('send');
    expect(lastInboundAt).not.toHaveBeenCalled();
  });

  /** A linked account always has one inbound message; this is belt and braces. */
  it('falls back to the signup date when no inbound message exists', async () => {
    const { policy: p } = policy(null);
    expect(await p.gate(user(), NOW)).toBe('pause-now');
    expect(
      await p.gate(user({ createdAt: new Date(NOW.getTime() - DAY) }), NOW),
    ).toBe('send');
  });

  it('honours a configured window other than the default', async () => {
    const { policy: p } = policy(new Date(NOW.getTime() - 10 * DAY), 7);
    expect(p.days).toBe(7);
    expect(await p.gate(user(), NOW)).toBe('pause-now');
  });

  it('writes and clears the pause marker', async () => {
    const { policy: p, setRemindersPausedAt } = policy(null);
    await p.pause('user-1', NOW);
    expect(setRemindersPausedAt).toHaveBeenCalledWith('user-1', NOW);
    await p.resume('user-1');
    expect(setRemindersPausedAt).toHaveBeenCalledWith('user-1', null);
  });
});
