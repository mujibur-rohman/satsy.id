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
import { ChannelLink, User } from '../../database/entities/index.js';
import { canUseWhatsApp } from '../users/plan.js';
import { ChannelLinkCodesRepository } from './channel-link-codes.repository.js';
import { ChannelLinksRepository } from './channel-links.repository.js';
import { API_ERRORS } from '../../common/copy/api-errors.copy.js';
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
  channelUsername?: string;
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
      throw new ServiceUnavailableException(API_ERRORS.telegramNotConfigured);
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
      throw new ForbiddenException(API_ERRORS.whatsappNeedsPro);
    }

    const phoneNumber = this.config.whatsappPoolNumber || await this.wahaPhoneNumber();

    if (!phoneNumber) {
      // F01 §7: never hand out a code that will not work.
      throw new ServiceUnavailableException(API_ERRORS.noWhatsappNumber);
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

  /** Resolve the sender after QR pairing without requiring a server restart. */
  private async wahaPhoneNumber(): Promise<string | undefined> {
    if (!this.config.wahaApiKey) return undefined;
    try {
      const session = encodeURIComponent(this.config.wahaSession ?? 'default');
      const response = await fetch(new URL(`/api/sessions/${session}`, this.config.wahaUrl ?? 'http://localhost:3200'), {
        headers: { 'X-Api-Key': this.config.wahaApiKey },
        signal: AbortSignal.timeout(5000), redirect: 'error',
      });
      if (!response.ok) return undefined;
      const state = await response.json() as { status?: string; me?: { id?: string } };
      if (state.status !== 'WORKING') return undefined;
      const match = /^(\d+)@(c\.us|s\.whatsapp\.net)$/.exec(state.me?.id ?? '');
      return match ? `+${match[1]}` : undefined;
    } catch { return undefined; }
  }

  /**
   * Spends a code and binds the channel identity to the account. One
   * transaction from end to end: a link that fails must not consume the code,
   * or the user is left holding a dead code and no channel.
   */
  async redeem(
    request: RedeemRequest,
  ): Promise<{ userId: string; link: ChannelLink }> {
    const { code, channel, channelUserId, channelUsername } = request;

    if (!code || !channelUserId) {
      throw new BadRequestException(API_ERRORS.linkRequestIncomplete);
    }

    return this.dataSource.transaction(async (manager) => {
      const spent = await this.codes.spend(manager, code, channel);

      if (!spent) {
        throw new NotFoundException(API_ERRORS.linkCodeSpent);
      }

      // Serialize channel activation with preference changes for this account.
      const user = await manager.getRepository(User).findOneOrFail({
        where: { id: spent.userId }, lock: { mode: 'pessimistic_write' },
      });
      if (channel === 'whatsapp' && !canUseWhatsApp(user)) {
        throw new ForbiddenException(API_ERRORS.whatsappNeedsPro);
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
          API_ERRORS.channelTakenByAnotherAccount(channel),
        );
      }

      // One active link per channel per account: two live Telegram chats would
      // leave "where does the reminder go?" undecidable. This only ever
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
          ...(channel === 'telegram' && channelUsername
            ? { channelUsername: normalizeTelegramUsername(channelUsername) }
            : {}),
          isActive: true,
          verifiedAt: new Date(),
        }),
      );

      // Connecting a channel explicitly selects it as the sole active channel.
      // Other links stay verified so the user can switch back in settings.
      await manager.getRepository(User).update(spent.userId, { primaryChannel: channel });

      this.logger.log(`Linked ${channel} to user ${spent.userId}`);

      return { userId: spent.userId, link };
    });
  }

  listChannels(userId: string): Promise<ChannelLink[]> {
    return this.links.listActive(userId);
  }

  async rememberTelegramUsername(
    userId: string,
    linkId: string,
    username: string,
  ): Promise<void> {
    const channelUsername = normalizeTelegramUsername(username);

    if (!channelUsername) return;

    await this.links.update(
      userId,
      { id: linkId, channel: 'telegram', isActive: true },
      { channelUsername },
    );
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

function normalizeTelegramUsername(username: string): string | undefined {
  const value = username.trim().replace(/^@/, '');

  return /^[A-Za-z0-9_]{1,64}$/.test(value) ? value : undefined;
}
