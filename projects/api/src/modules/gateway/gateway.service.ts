import { firstActionWelcome } from '../onboarding/first-action.js';
import { ConversationsRepository } from '../conversations/conversations.repository.js';
import { ConversationQueue } from '../conversations/conversation-queue.service.js';
import { IngestQueue } from '../ingest/ingest-queue.service.js';
import { IngestService } from '../ingest/ingest.service.js';
import {
  ConflictException,
  Injectable,
  Logger,
  Optional,
} from '@nestjs/common';
import type { Channel } from '../../common/types/channel.type.js';
import type { User } from '../../database/entities/index.js';
import { ChannelLinkingService } from '../channels/channel-linking.service.js';
import { UsersRepository } from '../users/users.repository.js';
import { UserPreferencesRepository } from '../users/user-preferences.repository.js';
import type { InboundMessage } from './channel-adapter.js';
import { ChannelRegistry } from './channel-registry.js';
import { GATEWAY_COPY, gatewayCopy } from './gateway.copy.js';
import { GroupsService } from '../groups/groups.service.js';

/** F01 §7: an unknown account gets one reply an hour, and nothing else. */
const GATE_REPLY_INTERVAL_MS = 60 * 60 * 1000;

const START_COMMAND = /^\/start(?:@\w+)?(?:\s+(\S+))?$/;

/**
 * What happens to a message once an adapter has normalised it.
 *
 * The gate of F01 §4.7 lives here and is the reason this runs before anything
 * else: an unlinked Telegram account creates no account, has no message
 * stored, and gets nothing processed. Without it, anyone who finds the bot
 * username can spend the AI budget under no identity that could be billed.
 */
@Injectable()
export class GatewayService {
  private readonly logger = new Logger(GatewayService.name);
  private readonly lastGateReply = new Map<string, number>();

  constructor(
    private readonly linking: ChannelLinkingService,
    private readonly users: UsersRepository,
    private readonly preferences: UserPreferencesRepository,
    private readonly conversations: ConversationsRepository,
    private readonly queue: ConversationQueue,
    private readonly ingest: IngestQueue,
    private readonly channels: ChannelRegistry,
    @Optional() private readonly groups?: GroupsService,
  ) {}

  async handle(inbound: InboundMessage): Promise<void> {
    // A group chat ID is not a person's Telegram identity. In particular,
    // never redeem a private /start code from a group message.
    if (inbound.chatType !== undefined && inbound.chatType !== 'private') {
      await this.groups?.handle(inbound);
      return;
    }
    const startToken = this.startToken(inbound.text);

    if (startToken) {
      await this.link(inbound, startToken);

      return;
    }

    const link = await this.linking.identify(
      inbound.channel,
      inbound.channelUserId,
    );

    if (link && !link.isActive) return;

    if (!link) {
      await this.refuse(inbound);

      return;
    }

    if (
      inbound.channel === 'telegram' &&
      inbound.channelUsername &&
      link.channelUsername !== inbound.channelUsername
    ) {
      await this.linking.rememberTelegramUsername(
        link.userId,
        link.id,
        inbound.channelUsername,
      );
    }

    const user = await this.users.findById(link.userId);
    if (!user) return;

    await this.users.touchLastSeen(user.id);

    // Any sign of life resumes reminders (F12 §6, InactivityPolicy). Done
    // before the primary-channel guard on purpose: someone writing from their
    // second channel is still someone who came back. The write only happens
    // for an account that is actually paused, so the common path is untouched.
    if (user.remindersPausedAt) {
      await this.users.setRemindersPausedAt(user.id, null);
      user.remindersPausedAt = null;
    }

    if (user.primaryChannel !== inbound.channel) return;

    if (this.isBareStart(inbound.text)) {
      await this.reply(inbound, gatewayCopy(user?.locale).alreadyLinked);

      return;
    }

    await this.accept(inbound, link.userId);
  }

  /** A deep link, or a code typed by hand. Both end here. */
  private async link(inbound: InboundMessage, code: string): Promise<void> {
    try {
      const { userId } = await this.linking.redeem({
        code,
        channel: inbound.channel,
        channelUserId: inbound.channelUserId,
        ...(inbound.channelUsername && {
          channelUsername: inbound.channelUsername,
        }),
      });

      // The survey runs before channel linking, so the persona is already
      // known by the time the first message goes out (F09-usulan §4.8).
      const preference = await this.preferences.find(userId);
      const persona = preference?.persona ?? 'ramah';
      const user = await this.users.findById(userId);

      await this.reply(
        inbound,
        firstActionWelcome(user?.locale, persona, preference?.needs),
      );
      // A WhatsApp bot is a phone number. Until it is a saved contact, its
      // reminders arrive from a bare number that is easy to miss or mistrust.
      if (inbound.channel === 'whatsapp') {
        await this.reply(
          inbound,
          gatewayCopy(user?.locale).saveContact,
          'save-contact',
        );
        // The card turns "save this number" into a single tap.
        await this.reply(inbound, '', 'contact-card', { name: 'satsy' });
      }
      this.logger.log(`Linked ${inbound.channel} chat to user ${userId}`);
    } catch (error) {
      await this.reply(
        inbound,
        error instanceof ConflictException
          ? GATEWAY_COPY.linkTakenByAnotherAccount
          : GATEWAY_COPY.linkCodeRejected,
      );
    }
  }

  /**
   * F01 §4.7 and §7. No account is created, the message is not stored, and the
   * invitation goes out at most once an hour — a stranger sending `/start`
   * twenty times gets one answer, not twenty.
   *
   * WhatsApp gets no invitation at all: the number is a real phone number, so
   * anyone who texts it by mistake would get a reply from a stranger. satsy
   * only talks on WhatsApp once the number is linked.
   */
  private async refuse(inbound: InboundMessage): Promise<void> {
    if (inbound.channel === 'whatsapp') return;

    const key = `${inbound.channel}:${inbound.channelUserId}`;
    const last = this.lastGateReply.get(key) ?? 0;

    if (Date.now() - last < GATE_REPLY_INTERVAL_MS) {
      return;
    }

    this.lastGateReply.set(key, Date.now());
    await this.reply(inbound, GATEWAY_COPY.signUpGate);
  }

  private async accept(inbound: InboundMessage, userId: string): Promise<void> {
    const turn = await this.conversations.accept(userId, inbound);

    // Media and links are handed to the ingest worker here rather than by the
    // agent worker alone, so downloading and reading start while the turn is
    // still on its way to a worker. The agent asks again anyway, which is what
    // covers a Redis outage in between.
    if (
      IngestService.needsIngest({
        mediaRefs: inbound.media ?? null,
        content: inbound.text ?? null,
      })
    ) {
      await this.ingest.enqueue(userId, turn.inboundMessageId);
    }

    await this.queue.enqueue(turn);
  }

  /** `part` tells apart two replies to the same inbound message. */
  private async reply(
    inbound: InboundMessage,
    text: string,
    part?: string,
    ownContactCard?: { name: string },
  ): Promise<void> {
    const adapter = this.channels.get(inbound.channel);
    if (!adapter)
      throw new Error(`No adapter registered for ${inbound.channel}`);
    const key = `gate:${inbound.channel}:${inbound.channelUserId}:${inbound.channelMessageId}`;
    await adapter.send(inbound.channelUserId, {
      text,
      idempotencyKey: part ? `${key}:${part}` : key,
      ...(ownContactCard && { ownContactCard }),
    });
  }

  private startToken(text: string | undefined): string | null {
    if (!text) return null;
    const value = text.trim();
    if (/^SATSY-[2-9A-HJ-NP-Z]{4}$/i.test(value)) return value.toUpperCase();
    return START_COMMAND.exec(value)?.[1] ?? null;
  }

  private isBareStart(text: string | undefined): boolean {
    return !!text && START_COMMAND.test(text.trim());
  }

  /** Used by the health surface and by tests that need to know who is loaded. */
  userFor(channel: Channel, channelUserId: string): Promise<User | null> {
    return this.linking
      .identify(channel, channelUserId)
      .then((link) =>
        link?.isActive
          ? this.users
              .findById(link.userId)
              .then((user) => (user?.primaryChannel === channel ? user : null))
          : null,
      );
  }
}
