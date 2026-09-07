import { Injectable, Logger } from '@nestjs/common';
import type { Channel } from '../../common/types/channel.type.js';
import type { ProactiveKind, User } from '../../database/entities/index.js';
import { ChannelLinkingService } from '../channels/channel-linking.service.js';
import {
  ChannelUnavailableError,
  type QuickAction,
} from '../gateway/channel-adapter.js';
import { ChannelRegistry } from '../gateway/channel-registry.js';
import { MessagesRepository } from '../messages/messages.repository.js';

export interface DeliveryRequest {
  text: string;
  buttons?: QuickAction[];
  proactiveKind?: ProactiveKind;
  proactiveBatchId?: string;
  /** Required: a retry after a crash must not send the same reminder twice. */
  idempotencyKey: string;
}

export interface DeliveryResult {
  channel: Channel;
  /** True when the primary channel could not be reached and a backup was used. */
  fellBack: boolean;
}

/** F03 §5: falling back silently would leave the user wondering why WhatsApp went quiet. */
const fallbackNotice = (locale: string): string =>
  locale === 'en-US'
    ? '\n\n(Your WhatsApp connection is unavailable, so I sent this here instead.)'
    : '\n\n(WhatsApp kamu lagi bermasalah, jadi aku kirim lewat sini dulu.)';

export class NoChannelAvailableError extends Error {
  constructor(readonly userId: string) {
    super(`No channel could be reached for user ${userId}`);
    this.name = 'NoChannelAvailableError';
  }
}

/**
 * Sends satsy's own messages, which since the proactive assistant was dropped
 * means reminders.
 *
 * F03 §5 asks for three things at once: the message goes to the primary
 * channel and not to both, a dead primary channel falls back to the other one,
 * and the user is told when that happens.
 */
@Injectable()
export class DeliveryService {
  private readonly logger = new Logger(DeliveryService.name);

  constructor(
    private readonly channels: ChannelRegistry,
    private readonly linking: ChannelLinkingService,
    private readonly messages: MessagesRepository,
  ) {}

  async deliver(user: User, request: DeliveryRequest): Promise<DeliveryResult> {
    const links = await this.linking.listChannels(user.id);

    // Primary first, the rest behind it. Sending to every linked channel would
    // mean the same reminder arriving twice.
    const ordered = [...links].sort((a, b) =>
      a.channel === user.primaryChannel
        ? -1
        : b.channel === user.primaryChannel
          ? 1
          : 0,
    );

    for (const [index, link] of ordered.entries()) {
      const fellBack = index > 0;
      const text = fellBack
        ? request.text + fallbackNotice(user.locale)
        : request.text;
      const adapter = this.channels.get(link.channel);

      if (!adapter) {
        continue;
      }

      try {
        const sent = await adapter.send(link.channelUserId, {
          text,
          buttons: request.buttons,
          idempotencyKey: request.idempotencyKey,
        });

        await this.messages.create(user.id, {
          channel: link.channel,
          channelMessageId: sent.channelMessageId || null,
          direction: 'outbound',
          role: 'assistant',
          content: text,
          proactiveKind: request.proactiveKind ?? null,
          proactiveBatchId: request.proactiveBatchId ?? null,
        });

        if (fellBack) {
          this.logger.warn(`Fell back to ${link.channel} for user ${user.id}`);
        }

        return { channel: link.channel, fellBack };
      } catch (error) {
        if (!(error instanceof ChannelUnavailableError)) {
          throw error;
        }

        this.logger.warn(
          `${link.channel} unavailable for user ${user.id}: ${error.message}`,
        );
      }
    }

    // Doc 02 §8: never silent. Nothing left to try here, so this surfaces as a
    // failed job rather than a message quietly dropped.
    throw new NoChannelAvailableError(user.id);
  }
}
