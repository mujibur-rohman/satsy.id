import { ConflictException, Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Channel } from '../../common/types/channel.type.js';
import type { User } from '../../database/entities/index.js';
import { AgentService } from '../agent/agent.service.js';
import { ChannelLinkingService } from '../channels/channel-linking.service.js';
import { ItemsService } from '../items/items.service.js';
import { UserPreferencesRepository } from '../users/user-preferences.repository.js';
import { MessagesRepository } from '../messages/messages.repository.js';
import { UsersRepository } from '../users/users.repository.js';
import type { InboundMessage } from './channel-adapter.js';
import { ChannelRegistry } from './channel-registry.js';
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
  private readonly lastGateReply = new Map<string, number>();

  constructor(
    private readonly linking: ChannelLinkingService,
    private readonly users: UsersRepository,
    private readonly messages: MessagesRepository,
    private readonly channels: ChannelRegistry,
    private readonly agent: AgentService,
    private readonly items: ItemsService,
    private readonly preferences: UserPreferencesRepository,
  ) {}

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

    // A tapped button is deterministic. Spending a model call on "done:<id>"
    // would cost money to reach an answer we already know.
    const action = this.buttonAction(inbound.text);

    if (action) {
      await this.reply(inbound, await this.runAction(userId, action), userId);

      return;
    }

    await this.think(inbound, userId);
  }

  private async think(inbound: InboundMessage, userId: string): Promise<void> {
    const user = await this.users.findById(userId);

    if (!user || !inbound.text) {
      return;
    }

    try {
      const reply = await this.agent.respond({
        user,
        preference: await this.preferences.find(userId),
        text: inbound.text,
      });

      await this.reply(inbound, reply.text, userId, {
        model: reply.model,
        tokensIn: reply.usage.inputTokens,
        tokensOut: reply.usage.outputTokens,
        cacheReadTokens: reply.usage.cachedTokens,
      });
    } catch (error) {
      // Doc 02 §8: an unanswered message damages trust more than a reply that
      // admits the failure.
      this.logger.error(`Agent failed for user ${userId}`, error);
      await this.reply(inbound, GATEWAY_COPY.agentUnavailable, userId);
    }
  }

  /** `done:<id>`, `snooze1h:<id>`, `snooze1d:<id>` — the buttons on a reminder. */
  private buttonAction(
    text: string | undefined,
  ): { verb: string; itemId: string } | null {
    const match = /^(done|snooze1h|snooze1d):([0-9a-f-]{36})$/.exec(
      text?.trim() ?? '',
    );

    return match ? { verb: match[1], itemId: match[2] } : null;
  }

  private async runAction(
    userId: string,
    action: { verb: string; itemId: string },
  ): Promise<string> {
    try {
      if (action.verb === 'done') {
        await this.items.complete(userId, action.itemId);

        return GATEWAY_COPY.itemDone;
      }

      const hours = action.verb === 'snooze1h' ? 1 : 24;
      const until = new Date(Date.now() + hours * 60 * 60 * 1000);
      await this.items.snooze(userId, action.itemId, {
        until: until.toISOString(),
      });

      return GATEWAY_COPY.itemSnoozed(
        hours === 1 ? 'satu jam lagi' : 'besok jam segini',
      );
    } catch {
      // Deleted between the message going out and the button being pressed.
      return GATEWAY_COPY.itemGone;
    }
  }

  private async reply(
    inbound: InboundMessage,
    text: string,
    userId?: string,
    usage?: {
      model: string;
      tokensIn: number;
      tokensOut: number;
      cacheReadTokens: number;
    },
  ): Promise<void> {
    const adapter = this.channels.get(inbound.channel);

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
      // Cost per user is a daily business metric, so it is written with the
      // message rather than into a telemetry table that may lag (03 §messages).
      await this.messages.create(userId, {
        channel: inbound.channel,
        channelMessageId: result.channelMessageId || null,
        direction: 'outbound',
        role: 'assistant',
        content: text,
        ...(usage && {
          model: usage.model,
          tokensIn: usage.tokensIn,
          tokensOut: usage.tokensOut,
          cacheReadTokens: usage.cacheReadTokens,
        }),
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
