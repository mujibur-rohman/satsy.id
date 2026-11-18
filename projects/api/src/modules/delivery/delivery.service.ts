import { DataSource } from 'typeorm';
import { Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ChannelsConfig } from '../../config/configuration.js';
import type { Channel } from '../../common/types/channel.type.js';
import { User, type ProactiveKind } from '../../database/entities/index.js';
import { ChannelLinkingService } from '../channels/channel-linking.service.js';
import {
  ChannelUnavailableError,
  type QuickAction,
} from '../gateway/channel-adapter.js';
import { ChannelRegistry } from '../gateway/channel-registry.js';
import { MessagesRepository } from '../messages/messages.repository.js';
import { planTier } from '../users/plan.js';

export interface DeliveryRequest {
  /** Explicit connected channel for account notices; regular reminders use the preference. */
  channel?: Channel;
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
    @Optional() private readonly config?: ConfigService,
  ) {}

  async deliver(user: User, request: DeliveryRequest): Promise<DeliveryResult> {
    if (user.accountKind === 'group') {
      const [group] = await this.source.query<
        {
          channel: string;
          status: string;
          owner_user_id: string;
        }[]
      >(
        `SELECT channel, status, owner_user_id FROM groups WHERE workspace_user_id = $1`,
        [user.id],
      );
      const channels = this.config?.get<ChannelsConfig>('channels');
      const enabled =
        group?.channel === 'telegram'
          ? channels?.telegramGroupPrivacyConfirmed === true
          : channels?.whatsappGroupsEnabled === true;
      const owner = group?.owner_user_id
        ? await this.source
            .getRepository(User)
            .findOneBy({ id: group.owner_user_id })
        : null;
      if (
        !enabled ||
        group?.status !== 'active' ||
        !owner ||
        planTier(owner) !== 'max'
      ) {
        throw new NoChannelAvailableError(user.id);
      }
    }
    const links = await this.linking.listChannels(user.id);

    // Refresh the account: a scheduled job may hold the old selection.
    const current = await this.source
      .getRepository(User)
      .findOneBy({ id: user.id });
    const selected = links.find(
      (link) => link.channel === (request.channel ?? current?.primaryChannel),
    );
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
