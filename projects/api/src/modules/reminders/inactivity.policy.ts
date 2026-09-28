import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ChannelsConfig } from '../../config/configuration.js';
import type { User } from '../../database/entities/index.js';
import { MessagesRepository } from '../messages/messages.repository.js';
import { UsersRepository } from '../users/users.repository.js';

/**
 * Stops reminders for accounts that have gone quiet (F12 §6).
 *
 * The reasoning is about the number, not the person: outbound messages that
 * are never answered drag a pool number's reply rate down, and reply rate
 * moves Meta's hand harder than raw volume does. That is also why this only
 * applies to WhatsApp — a Telegram account has no number to protect, so
 * pausing its reminders would spend product value and buy nothing.
 *
 * Checked lazily, when a reminder is about to go out, rather than swept on a
 * schedule: no extra job to run and keep alive, the cost lands only on users
 * who actually have a reminder firing, and a returning user needs nothing to
 * undo the pause beyond saying something.
 */
export type ReminderGate = 'send' | 'pause-now' | 'already-paused';

@Injectable()
export class InactivityPolicy {
  private readonly config: ChannelsConfig;

  constructor(
    private readonly messages: MessagesRepository,
    private readonly users: UsersRepository,
    config: ConfigService,
  ) {
    this.config = config.getOrThrow<ChannelsConfig>('channels');
  }

  get days(): number {
    return this.config.reminderInactivityDays ?? 30;
  }

  /**
   * `pause-now` is returned exactly once per quiet stretch — the caller is
   * expected to send the farewell and then call {@link pause}.
   */
  async gate(user: User, now = new Date()): Promise<ReminderGate> {
    if (user.accountKind === 'group') return 'send';
    if (user.remindersPausedAt) return 'already-paused';
    if (user.primaryChannel !== 'whatsapp') return 'send';

    const last = (await this.messages.lastInboundAt(user.id)) ?? user.createdAt;
    const silentMs = now.getTime() - last.getTime();
    return silentMs > this.days * 86_400_000 ? 'pause-now' : 'send';
  }

  async pause(userId: string, at = new Date()): Promise<void> {
    await this.users.setRemindersPausedAt(userId, at);
  }

  /** Any inbound message resumes reminders, on whichever channel it arrived. */
  async resume(userId: string): Promise<void> {
    await this.users.setRemindersPausedAt(userId, null);
  }
}
