import { randomUUID } from 'node:crypto';
import { ConfigModule } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { configuration } from '../src/config/configuration.js';
import { validateEnv } from '../src/config/env.validation.js';
import { Message, User } from '../src/database/entities/index.js';
import { DatabaseModule } from '../src/database/database.module.js';
import { ChannelLinkingService } from '../src/modules/channels/channel-linking.service.js';
import { GatewayModule } from '../src/modules/gateway/gateway.module.js';
import { ChannelRegistry } from '../src/modules/gateway/channel-registry.js';
import { GatewayService } from '../src/modules/gateway/gateway.service.js';
import { GATEWAY_COPY } from '../src/modules/gateway/gateway.copy.js';
import type {
  ChannelAdapter,
  InboundMessage,
  OutboundMessage,
  SendResult,
} from '../src/modules/gateway/channel-adapter.js';

/** Records what satsy would have said, so the gate can be tested without Telegram. */
class FakeAdapter implements ChannelAdapter {
  readonly channel = 'telegram' as const;
  readonly sent: { to: string; message: OutboundMessage }[] = [];

  async start(): Promise<void> {}
  async stop(): Promise<void> {}

  async send(to: string, message: OutboundMessage): Promise<SendResult> {
    this.sent.push({ to, message });

    return { channelMessageId: String(this.sent.length), deduplicated: false };
  }

  async fetchMedia(): Promise<Buffer> {
    return Buffer.alloc(0);
  }

  async health() {
    return { channel: this.channel, connected: true };
  }

  get texts(): string[] {
    return this.sent.map((entry) => entry.message.text);
  }
}

describe('Channel gateway (e2e)', () => {
  let moduleRef: TestingModule;
  let gateway: GatewayService;
  let registry: ChannelRegistry;
  let linking: ChannelLinkingService;
  let dataSource: DataSource;
  let adapter: FakeAdapter;
  let rina: User;
  let dimas: User;

  const chat = (): string => `tg-${randomUUID()}`;

  const inbound = (channelUserId: string, text: string): InboundMessage => ({
    channel: 'telegram',
    channelUserId,
    channelMessageId: randomUUID(),
    receivedAt: new Date(),
    text,
    raw: {},
  });

  const newUser = (name: string): Promise<User> => {
    const users = dataSource.getRepository(User);

    return users.save(
      users.create({
        googleSub: `test-${randomUUID()}`,
        email: `${name}@example.test`,
        displayName: name,
      }),
    );
  };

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
        GatewayModule,
      ],
    }).compile();

    gateway = moduleRef.get(GatewayService);
    registry = moduleRef.get(ChannelRegistry);
    linking = moduleRef.get(ChannelLinkingService);
    dataSource = moduleRef.get(DataSource);
  });

  beforeEach(async () => {
    adapter = new FakeAdapter();
    registry.register(adapter);
    rina = await newUser('Rina');
    dimas = await newUser('Dimas');
  });

  afterEach(async () => {
    await dataSource.getRepository(User).delete([rina.id, dimas.id]);
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  describe('the /start gate (F01 §4.7)', () => {
    it('invites an unknown account to sign up on the web', async () => {
      await gateway.handle(inbound(chat(), '/start'));

      expect(adapter.texts).toEqual([GATEWAY_COPY.signUpGate]);
    });

    /** Without this, anyone who finds the bot username can spend the AI budget. */
    it('stores nothing and answers nothing to an unknown account that just talks', async () => {
      const message = inbound(chat(), 'ingetin besok jam 9 meeting');

      await gateway.handle(message);

      expect(adapter.sent).toHaveLength(1);
      expect(adapter.texts[0]).toBe(GATEWAY_COPY.signUpGate);
      // Scoped to this message: the suites run in parallel, so a count of the
      // whole table would be measuring the other tests.
      const stored = await dataSource
        .getRepository(Message)
        .countBy({ channelMessageId: message.channelMessageId });
      expect(stored).toBe(0);
    });

    /** F01 §7: at most one reply an hour per Telegram account. */
    it('answers a repeating stranger once, then stays quiet', async () => {
      const stranger = chat();

      await gateway.handle(inbound(stranger, '/start'));
      await gateway.handle(inbound(stranger, '/start'));
      await gateway.handle(inbound(stranger, 'halo?'));

      expect(adapter.sent).toHaveLength(1);
    });

    it('binds a stranger chat to no account at all', async () => {
      const stranger = chat();

      await gateway.handle(inbound(stranger, '/start'));

      expect(await linking.identify('telegram', stranger)).toBeNull();
    });
  });

  describe('linking through a deep link', () => {
    it('links the account and welcomes the user by name', async () => {
      const { code } = await linking.offerTelegram(rina.id);
      const telegramChat = chat();

      await gateway.handle(inbound(telegramChat, `/start ${code}`));

      expect(adapter.texts[0]).toContain('Halo, Rina');
      const link = await linking.identify('telegram', telegramChat);
      expect(link?.userId).toBe(rina.id);
    });

    it('sends an expired code back to the web for a new one', async () => {
      await gateway.handle(inbound(chat(), '/start lnk_nonexistent'));

      expect(adapter.texts).toEqual([GATEWAY_COPY.linkCodeRejected]);
    });

    /** F01 §5: refuse, and never move the identity quietly. */
    it('refuses a chat that already belongs to another account', async () => {
      const taken = chat();
      const first = await linking.offerTelegram(dimas.id);
      await gateway.handle(inbound(taken, `/start ${first.code}`));

      const second = await linking.offerTelegram(rina.id);
      await gateway.handle(inbound(taken, `/start ${second.code}`));

      expect(adapter.texts.at(-1)).toBe(GATEWAY_COPY.linkTakenByAnotherAccount);
      expect((await linking.identify('telegram', taken))?.userId).toBe(
        dimas.id,
      );
    });

    it('tells an already-linked chat that it is already linked', async () => {
      const { code } = await linking.offerTelegram(rina.id);
      const telegramChat = chat();
      await gateway.handle(inbound(telegramChat, `/start ${code}`));

      await gateway.handle(inbound(telegramChat, '/start'));

      expect(adapter.texts.at(-1)).toBe(GATEWAY_COPY.alreadyLinked);
    });
  });

  describe('a message from a linked account', () => {
    let telegramChat: string;

    beforeEach(async () => {
      telegramChat = chat();
      const { code } = await linking.offerTelegram(rina.id);
      await gateway.handle(inbound(telegramChat, `/start ${code}`));
      adapter.sent.length = 0;
    });

    it('stores the message against the account and answers', async () => {
      await gateway.handle(inbound(telegramChat, 'bayar listrik besok'));

      const stored = await dataSource
        .getRepository(Message)
        .find({ where: { userId: rina.id }, order: { createdAt: 'ASC' } });

      expect(
        stored.map((message) => [message.direction, message.content]),
      ).toEqual([
        ['inbound', 'bayar listrik besok'],
        ['outbound', GATEWAY_COPY.notProcessingYet],
      ]);
    });

    /**
     * Telegram redelivers updates after a restart and WAHA retries failed
     * webhooks, so the same message arriving twice is expected (F12 §7).
     */
    it('ignores a redelivered message instead of storing it twice', async () => {
      const message = inbound(telegramChat, 'sekali saja');

      await gateway.handle(message);
      await gateway.handle(message);

      const stored = await dataSource
        .getRepository(Message)
        .count({ where: { userId: rina.id, direction: 'inbound' } });
      expect(stored).toBe(1);
    });

    it('stops processing once the channel is unlinked', async () => {
      const link = await linking.identify('telegram', telegramChat);
      await linking.unlink(rina.id, link!.id);
      adapter.sent.length = 0;

      await gateway.handle(inbound(telegramChat, 'masih bisa?'));

      expect(adapter.texts).toEqual([GATEWAY_COPY.signUpGate]);
    });
  });
});
