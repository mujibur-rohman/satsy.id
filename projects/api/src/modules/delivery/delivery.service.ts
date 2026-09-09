import { DataSource } from 'typeorm';
import { Injectable, Logger } from '@nestjs/common';
import type { Channel } from '../../common/types/channel.type.js';
import { User, type ProactiveKind } from '../../database/entities/index.js';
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
  /** Retained for API compatibility; automatic channel fallback is disabled. */
  fellBack: boolean;
}

export class NoChannelAvailableError extends Error {
  constructor(readonly userId: string) {
    super(`No channel could be reached for user ${userId}`);
    this.name = 'NoChannelAvailableError';
  }
}

/** Delivers only to the selected channel; outages remain retryable failures. */
@Injectable()
export class DeliveryService {
  private readonly logger = new Logger(DeliveryService.name);

  constructor(
    private readonly channels: ChannelRegistry,
    private readonly linking: ChannelLinkingService,
    private readonly messages: MessagesRepository,
    private readonly source: DataSource,
  ) {}

  async deliver(user: User, request: DeliveryRequest): Promise<DeliveryResult> {
    const links = await this.linking.listChannels(user.id);

    // Refresh the account: a scheduled job may hold the old selection.
    const current = await this.source.getRepository(User).findOneBy({ id: user.id });
    const selected = links.find(link => link.channel === current?.primaryChannel);
    for (const link of selected ? [selected] : []) {
      const fellBack = false;
      const text = request.text;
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
