import {
  ForbiddenException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { DataSource } from 'typeorm';
import type { ChannelsConfig } from '../../config/configuration.js';
import type { User } from '../../database/entities/index.js';
import type { ChannelLinkCodesRepository } from './channel-link-codes.repository.js';
import type { ChannelLinksRepository } from './channel-links.repository.js';
import { ChannelLinkingService } from './channel-linking.service.js';

const freeUser = { id: 'user-1', plan: 'free', planExpiresAt: null } as User;
const proUser = {
  id: 'user-2',
  plan: 'pro',
  planExpiresAt: new Date(Date.now() + 86_400_000),
} as User;

const codes = {
  issue: async (
    _userId: string,
    _channel: string,
    code: string,
    expiresAt: Date,
  ) => ({
    code,
    expiresAt,
  }),
} as unknown as ChannelLinkCodesRepository;

const build = (config: ChannelsConfig): ChannelLinkingService =>
  new ChannelLinkingService(
    {} as ChannelLinksRepository,
    codes,
    {} as DataSource,
    { getOrThrow: () => config } as unknown as ConfigService,
  );

describe('ChannelLinkingService offers', () => {
  it('builds the Telegram deep link around the issued code', async () => {
    const offer = await build({
      telegramBotUsername: 'satsy_bot',
    }).offerTelegram('user-1');

    expect(offer.deepLink).toBe(`https://t.me/satsy_bot?start=${offer.code}`);
    expect(offer.code).toMatch(/^lnk_/);
    expect(offer.expiresAt.getTime()).toBeGreaterThan(Date.now());
  });

  it('refuses a deep link rather than pointing it at no bot', async () => {
    await expect(build({}).offerTelegram('user-1')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  /** F01 §4.5 — and the rule holds wherever the request comes from, web or chat. */
  it('keeps WhatsApp away from the free plan', async () => {
    await expect(
      build({ whatsappPoolNumber: '+628123456789' }).offerWhatsApp(freeUser),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('opens WhatsApp on Pro', async () => {
    const offer = await build({
      whatsappPoolNumber: '+628123456789',
    }).offerWhatsApp(proUser);

    expect(offer.code).toMatch(/^SATSY-[2-9A-HJ-NP-Z]{4}$/);
    expect(offer.phoneNumber).toBe('+628123456789');
  });

  /** F01 §7: never hand out a code that will not work. */
  it('holds the code back when no pool number is available', async () => {
    await expect(build({}).offerWhatsApp(proUser)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});

describe('WAHA sender discovery', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('discovers the paired number when WHATSAPP_POOL_NUMBER is empty', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          new Response(
            JSON.stringify({
              status: 'WORKING',
              me: { id: '628123456789@c.us' },
            }),
          ),
        ),
    );
    const offer = await build({ wahaApiKey: 'test' }).offerWhatsApp(proUser);
    expect(offer.phoneNumber).toBe('+628123456789');
  });
  it('does not issue a code before QR pairing succeeds', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify({ status: 'SCAN_QR_CODE' })),
        ),
    );
    await expect(
      build({ wahaApiKey: 'test' }).offerWhatsApp(proUser),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
