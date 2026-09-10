import { randomUUID } from 'node:crypto';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { configuration } from '../src/config/configuration.js';
import { validateEnv } from '../src/config/env.validation.js';
import { ChannelLinkCode, User } from '../src/database/entities/index.js';
import { DatabaseModule } from '../src/database/database.module.js';
import { ChannelLinkingService } from '../src/modules/channels/channel-linking.service.js';
import { ChannelsModule } from '../src/modules/channels/channels.module.js';

/**
 * Redemption is what the channel gateway calls when `/start` arrives, so it is
 * exercised as a service rather than over HTTP — nothing outside the server
 * ever spends a code.
 */
describe('Channel linking (e2e)', () => {
  let moduleRef: TestingModule;
  let linking: ChannelLinkingService;
  let dataSource: DataSource;
  let rina: User;
  let dimas: User;

  const newUser = (name: string): Promise<User> => {
    const users = dataSource.getRepository(User);

    return users.save(
      users.create({
        googleSub: `test-${randomUUID()}`,
        email: `${name}@example.test`,
      }),
    );
  };

  const codeFor = async (userId: string): Promise<string> =>
    (await linking.offerTelegram(userId)).code;

  const chatId = (): string => `tg-${randomUUID()}`;

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          load: [configuration],
          validate: validateEnv,
          envFilePath: ['.env.local', '.env'],
        }),
        DatabaseModule,
        ChannelsModule,
      ],
    }).compile();

    linking = moduleRef.get(ChannelLinkingService);
    dataSource = moduleRef.get(DataSource);
  });

  beforeEach(async () => {
    rina = await newUser('rina');
    dimas = await newUser('dimas');
  });

  afterEach(async () => {
    await dataSource.getRepository(User).delete([rina.id, dimas.id]);
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  it('links Telegram from a deep link without the user typing anything', async () => {
    const channelUserId = chatId();
    const { userId, link } = await linking.redeem({
      code: await codeFor(rina.id),
      channel: 'telegram',
      channelUserId,
      channelUsername: 'rina_satsy',
    });

    expect(userId).toBe(rina.id);
    expect(link).toMatchObject({
      channel: 'telegram',
      channelUserId,
      channelUsername: 'rina_satsy',
      isActive: true,
    });
    expect(link.verifiedAt).not.toBeNull();
  });

  it('spends a code exactly once', async () => {
    const code = await codeFor(rina.id);
    await linking.redeem({
      code,
      channel: 'telegram',
      channelUserId: chatId(),
    });

    await expect(
      linking.redeem({ code, channel: 'telegram', channelUserId: chatId() }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejects a code that has expired', async () => {
    const code = await codeFor(rina.id);
    await dataSource
      .getRepository(ChannelLinkCode)
      .update(code, { expiresAt: new Date(Date.now() - 60_000) });

    await expect(
      linking.redeem({ code, channel: 'telegram', channelUserId: chatId() }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejects a Telegram code presented on WhatsApp', async () => {
    await expect(
      linking.redeem({
        code: await codeFor(rina.id),
        channel: 'whatsapp',
        channelUserId: '628123456789@s.whatsapp.net',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('issuing a new code retires the previous unused one', async () => {
    const first = await codeFor(rina.id);
    const second = await codeFor(rina.id);

    expect(second).not.toBe(first);
    await expect(
      linking.redeem({
        code: first,
        channel: 'telegram',
        channelUserId: chatId(),
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      linking.redeem({
        code: second,
        channel: 'telegram',
        channelUserId: chatId(),
      }),
    ).resolves.toBeDefined();
  });

  describe('when the identity already belongs to someone else', () => {
    let taken: string;

    beforeEach(async () => {
      taken = chatId();
      await linking.redeem({
        code: await codeFor(dimas.id),
        channel: 'telegram',
        channelUserId: taken,
      });
    });

    it('refuses instead of moving the account quietly', async () => {
      await expect(
        linking.redeem({
          code: await codeFor(rina.id),
          channel: 'telegram',
          channelUserId: taken,
        }),
      ).rejects.toBeInstanceOf(ConflictException);

      const link = await linking.identify('telegram', taken);
      expect(link?.userId).toBe(dimas.id);
    });

    /**
     * The reason redemption is one transaction: a refused link must roll the
     * spend back, or the user is left holding a dead code for a mistake that
     * was not theirs.
     */
    it('leaves the rejected code still usable', async () => {
      const code = await codeFor(rina.id);

      await expect(
        linking.redeem({ code, channel: 'telegram', channelUserId: taken }),
      ).rejects.toBeInstanceOf(ConflictException);

      await expect(
        linking.redeem({ code, channel: 'telegram', channelUserId: chatId() }),
      ).resolves.toMatchObject({ userId: rina.id });
    });
  });

  it('keeps one active link per channel when the same user relinks', async () => {
    await linking.redeem({
      code: await codeFor(rina.id),
      channel: 'telegram',
      channelUserId: chatId(),
    });
    await linking.redeem({
      code: await codeFor(rina.id),
      channel: 'telegram',
      channelUserId: chatId(),
    });

    const active = await linking.listChannels(rina.id);
    expect(active).toHaveLength(1);
  });

  /** F01 §4.8: a WhatsApp-only account is legitimate, so the first link decides. */
  it('makes the first linked channel the primary one', async () => {
    const users = dataSource.getRepository(User);
    await users.update(rina.id, { primaryChannel: 'telegram' });

    const code = await linking.offerTelegram(rina.id);
    await dataSource
      .getRepository(ChannelLinkCode)
      .update(code.code, { targetChannel: 'whatsapp' });

    await linking.redeem({
      code: code.code,
      channel: 'whatsapp',
      channelUserId: '628123456789@s.whatsapp.net',
    });

    expect((await users.findOneByOrFail({ id: rina.id })).primaryChannel).toBe(
      'whatsapp',
    );
  });

  /** The `/start` gate of F01 §4.7: an unknown chat is identified as nobody. */
  it('does not recognise an unlinked chat', async () => {
    await expect(linking.identify('telegram', chatId())).resolves.toBeNull();
  });

  it('unlinks a channel from the account that owns it', async () => {
    const { link } = await linking.redeem({
      code: await codeFor(rina.id),
      channel: 'telegram',
      channelUserId: chatId(),
    });

    await expect(linking.unlink(dimas.id, link.id)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(linking.unlink(rina.id, link.id)).resolves.toBeUndefined();
    await expect(linking.listChannels(rina.id)).resolves.toHaveLength(0);
  });
});
