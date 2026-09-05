import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import type { Channel } from '../../common/types/channel.type.js';
import type { ChannelsConfig } from '../../config/configuration.js';
import { ChannelLink, type User } from '../../database/entities/index.js';
import { canUseWhatsApp } from '../users/plan.js';
import { ChannelLinkCodesRepository } from './channel-link-codes.repository.js';
import { ChannelLinksRepository } from './channel-links.repository.js';
import {
  TELEGRAM_CODE_TTL_MINUTES,
  WHATSAPP_CODE_TTL_MINUTES,
  expiryFromNow,
  telegramLinkCode,
  whatsappLinkCode,
} from './link-code.js';

export interface TelegramLinkOffer {
  code: string;
  deepLink: string;
  expiresAt: Date;
}

export interface WhatsAppLinkOffer {
  code: string;
  phoneNumber: string;
  expiresAt: Date;
}

export interface RedeemRequest {
  code: string;
  channel: Channel;
  channelUserId: string;
}

/**
 * Channel linking, for both the dashboard and the channel gateway.
 *
 * The gateway is a different process of this same codebase
 * (02-arsitektur-teknis.md §2), so it calls `redeem` directly rather than over
 * HTTP — which is why redemption has no route: nothing outside the server ever
 * needs to spend a code.
 */
@Injectable()
export class ChannelLinkingService {
  private readonly logger = new Logger(ChannelLinkingService.name);
  private readonly config: ChannelsConfig;

  constructor(
    private readonly links: ChannelLinksRepository,
    private readonly codes: ChannelLinkCodesRepository,
    private readonly dataSource: DataSource,
    config: ConfigService,
  ) {
    this.config = config.getOrThrow<ChannelsConfig>('channels');
  }

  async offerTelegram(userId: string): Promise<TelegramLinkOffer> {
    const bot = this.config.telegramBotUsername;

    if (!bot) {
      throw new ServiceUnavailableException(
        'Telegram linking is not configured on this server',
      );
    }

    const expiresAt = expiryFromNow(TELEGRAM_CODE_TTL_MINUTES);
    const { code } = await this.codes.issue(
      userId,
      'telegram',
      telegramLinkCode(),
      expiresAt,
    );

    return { code, deepLink: `https://t.me/${bot}?start=${code}`, expiresAt };
  }

  /**
   * F01 §4.5: WhatsApp is Pro and trial only. The plan is checked here rather
   * than in the controller, because the same rule has to hold when the request
   * arrives from Telegram ("hubungkan whatsapp") instead of from the web.
   */
  async offerWhatsApp(user: User): Promise<WhatsAppLinkOffer> {
    if (!canUseWhatsApp(user)) {
      throw new ForbiddenException(
        'WhatsApp is available on Pro and during the trial',
      );
    }

    const phoneNumber = this.config.whatsappPoolNumber;

    if (!phoneNumber) {
      // F01 §7: never hand out a code that will not work.
      throw new ServiceUnavailableException(
        'No WhatsApp number is available right now, try again shortly',
      );
    }

    const expiresAt = expiryFromNow(WHATSAPP_CODE_TTL_MINUTES);
    const { code } = await this.codes.issue(
      user.id,
      'whatsapp',
      whatsappLinkCode(),
      expiresAt,
    );

    return { code, phoneNumber, expiresAt };
  }

  /**
   * Spends a code and binds the channel identity to the account. One
   * transaction from end to end: a link that fails must not consume the code,
   * or the user is left holding a dead code and no channel.
   */
  async redeem(
    request: RedeemRequest,
  ): Promise<{ userId: string; link: ChannelLink }> {
    const { code, channel, channelUserId } = request;

    if (!code || !channelUserId) {
      throw new BadRequestException(
        'Link code and channel identity are both required',
      );
    }

    return this.dataSource.transaction(async (manager) => {
      const spent = await this.codes.spend(manager, code, channel);

      if (!spent) {
        throw new NotFoundException(
          'That link code is not valid any more — ask for a new one',
        );
      }

      const repository = manager.getRepository(ChannelLink);
      const existing = await repository.findOne({
        where: { channel, channelUserId },
      });

      if (existing && existing.userId !== spent.userId) {
        // F01 §7: refuse, and do not quietly move the identity. Throwing rolls
        // the spend back, so the other account is untouched and this user's
        // code is not burned on someone else's mistake.
        throw new ConflictException(
          `That ${channel} account is already linked to another satsy account`,
        );
      }

      // One active link per channel per account: two live Telegram chats would
      // leave "where does the morning brief go?" undecidable. This only ever
      // retires the same user's own earlier link.
      await repository.update(
        { userId: spent.userId, channel, isActive: true },
        { isActive: false },
      );

      const link = await repository.save(
        repository.create({
          ...existing,
          userId: spent.userId,
          channel,
          channelUserId,
          isActive: true,
          verifiedAt: new Date(),
        }),
      );

      // F01 §4.8: a WhatsApp-only account is legitimate, so the first channel
      // linked becomes the one proactive messages go out on.
      await manager.query(
        `UPDATE users
            SET primary_channel = $2
          WHERE id = $1
            AND NOT EXISTS (
              SELECT 1 FROM channel_links
               WHERE user_id = $1 AND is_active AND id <> $3
            )`,
        [spent.userId, channel, link.id],
      );

      this.logger.log(`Linked ${channel} to user ${spent.userId}`);

      return { userId: spent.userId, link };
    });
  }

  listChannels(userId: string): Promise<ChannelLink[]> {
    return this.links.listActive(userId);
  }

  /** F01 §4.9: losing a phone or a Telegram account is fixed from the web. */
  async unlink(userId: string, linkId: string): Promise<void> {
    await this.links.update(
      userId,
      { id: linkId, isActive: true },
      { isActive: false },
    );
  }

  /** Used by the `/start` gate of F01 §4.7 — an unlinked chat is processed no further. */
  identify(
    channel: Channel,
    channelUserId: string,
  ): Promise<ChannelLink | null> {
    return this.links.findByIdentity(channel, channelUserId);
  }
}
