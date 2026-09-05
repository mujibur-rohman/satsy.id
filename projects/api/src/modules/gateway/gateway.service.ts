import { ConflictException, Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Channel } from '../../common/types/channel.type.js';
import type { User } from '../../database/entities/index.js';
import { ChannelLinkingService } from '../channels/channel-linking.service.js';
import { MessagesRepository } from '../messages/messages.repository.js';
import { UsersRepository } from '../users/users.repository.js';
import type { ChannelAdapter, InboundMessage } from './channel-adapter.js';
import { GATEWAY_COPY } from './gateway.copy.js';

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
  private readonly adapters = new Map<Channel, ChannelAdapter>();
  private readonly lastGateReply = new Map<string, number>();

  constructor(
    private readonly linking: ChannelLinkingService,
    private readonly users: UsersRepository,
    private readonly messages: MessagesRepository,
  ) {}

  register(adapter: ChannelAdapter): void {
    this.adapters.set(adapter.channel, adapter);
  }

  async handle(inbound: InboundMessage): Promise<void> {
    const startToken = this.startToken(inbound.text);

    if (startToken) {
      await this.link(inbound, startToken);

      return;
    }

    const link = await this.linking.identify(
      inbound.channel,
      inbound.channelUserId,
    );

    if (!link?.isActive) {
      await this.refuse(inbound);

      return;
    }

    if (this.isBareStart(inbound.text)) {
      await this.reply(inbound, GATEWAY_COPY.alreadyLinked);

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
      });

      const user = await this.users.findById(userId);
      await this.reply(
        inbound,
        GATEWAY_COPY.welcome(user?.displayName ?? null),
      );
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
   */
  private async refuse(inbound: InboundMessage): Promise<void> {
    const key = `${inbound.channel}:${inbound.channelUserId}`;
    const last = this.lastGateReply.get(key) ?? 0;

    if (Date.now() - last < GATE_REPLY_INTERVAL_MS) {
      return;
    }

    this.lastGateReply.set(key, Date.now());
    await this.reply(inbound, GATEWAY_COPY.signUpGate);
  }

  private async accept(inbound: InboundMessage, userId: string): Promise<void> {
    if (await this.messages.alreadySeen(userId, inbound.channelMessageId)) {
      this.logger.debug(
        `Ignoring repeat delivery of ${inbound.channelMessageId}`,
      );

      return;
    }

    await this.messages.create(userId, {
      channel: inbound.channel,
      channelMessageId: inbound.channelMessageId,
      direction: 'inbound',
      role: 'user',
      content: inbound.text ?? null,
      mediaRefs: inbound.media ?? null,
    });

    // This is where the message will be queued for the ingest and agent
    // workers (02-arsitektur-teknis.md §5.1). Until they exist, saying so is
    // the only honest answer — doc 02 §8: satsy is never silent.
    await this.reply(inbound, GATEWAY_COPY.notProcessingYet, userId);
  }

  private async reply(
    inbound: InboundMessage,
    text: string,
    userId?: string,
  ): Promise<void> {
    const adapter = this.adapters.get(inbound.channel);

    if (!adapter) {
      this.logger.error(`No adapter registered for ${inbound.channel}`);

      return;
    }

    const result = await adapter.send(inbound.channelUserId, {
      text,
      idempotencyKey: `reply:${inbound.channel}:${inbound.channelMessageId}:${randomUUID()}`,
    });

    // Only a known account has somewhere to file the outbound message. A reply
    // to a stranger is deliberately not stored (F01 §4.7).
    if (userId) {
      await this.messages.create(userId, {
        channel: inbound.channel,
        channelMessageId: result.channelMessageId || null,
        direction: 'outbound',
        role: 'assistant',
        content: text,
      });
    }
  }

  private startToken(text: string | undefined): string | null {
    return text ? (START_COMMAND.exec(text.trim())?.[1] ?? null) : null;
  }

  private isBareStart(text: string | undefined): boolean {
    return !!text && START_COMMAND.test(text.trim());
  }

  /** Used by the health surface and by tests that need to know who is loaded. */
  userFor(channel: Channel, channelUserId: string): Promise<User | null> {
    return this.linking
      .identify(channel, channelUserId)
      .then((link) =>
        link?.isActive ? this.users.findById(link.userId) : null,
      );
  }
}
