import { getQueueToken } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { AgentTurn } from '../src/database/entities/agent-turn.entity.js';
import { ConversationsWorkerModule } from '../src/modules/conversations/conversations-worker.module.js';
import { ConversationWorker } from '../src/modules/conversations/conversation-worker.service.js';
import { ConversationsRepository } from '../src/modules/conversations/conversations.repository.js';
import { conversationJobId } from '../src/modules/conversations/conversation-queue.service.js';
import { AGENT_QUEUE } from '../src/modules/queue/queue.module.js';
import { randomUUID } from 'node:crypto';
import { ConfigModule } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { configuration } from '../src/config/configuration.js';
import { validateEnv } from '../src/config/env.validation.js';
import { Item, Message, User } from '../src/database/entities/index.js';
import { DatabaseModule } from '../src/database/database.module.js';
import { AgentService } from '../src/modules/agent/agent.service.js';
import { ChannelLinkingService } from '../src/modules/channels/channel-linking.service.js';
import { ChannelLinkCodesRepository } from '../src/modules/channels/channel-link-codes.repository.js';
import {
  expiryFromNow,
  whatsappLinkCode,
} from '../src/modules/channels/link-code.js';
import { ItemsService } from '../src/modules/items/items.service.js';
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
  constructor(readonly channel: 'telegram' | 'whatsapp' = 'telegram') {}
  readonly sent: { to: string; message: OutboundMessage }[] = [];

  async start(): Promise<void> {}
  async stop(): Promise<void> {}
  readonly typed: string[] = [];
  async typing(to: string) {
    this.typed.push(to);
  }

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
  let items: ItemsService;
  const agentReplies: string[] = [];

  const handle = async (message: InboundMessage): Promise<void> => {
    await gateway.handle(message);
    const link = await linking.identify(message.channel, message.channelUserId);
    if (!link) return;
    const turns = moduleRef.get(ConversationsRepository);
    const worker = moduleRef.get(ConversationWorker);
    const pending = await turns.firstPending(link.userId);
    if (pending) await worker.run({ userId: link.userId, turnId: pending.id });
  };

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
        ConversationsWorkerModule,
      ],
    })
      // Stubbed so the suite asserts the same thing whether or not a developer
      // has an OpenAI key in their .env.
      .overrideProvider(AgentService)
      .useValue({
        isConfigured: true,
        respond: async () => ({
          text: agentReplies.shift() ?? 'oke',
          model: 'gpt-4o-mini',
          usage: {
            inputTokens: 120,
            outputTokens: 30,
            cachedTokens: 96,
            reasoningTokens: 0,
          },
          toolCalls: 1,
        }),
      })
      .compile();

    gateway = moduleRef.get(GatewayService);
    registry = moduleRef.get(ChannelRegistry);
    linking = moduleRef.get(ChannelLinkingService);
    dataSource = moduleRef.get(DataSource);
    items = moduleRef.get(ItemsService);
  });

  beforeEach(async () => {
    adapter = new FakeAdapter();
    registry.register(adapter);
    rina = await newUser('Rina');
    dimas = await newUser('Dimas');
  });

  afterEach(async () => {
    const queue = moduleRef.get<Queue>(getQueueToken(AGENT_QUEUE));
    for (const userId of [rina.id, dimas.id]) {
      const turns = await dataSource
        .getRepository(AgentTurn)
        .findBy({ userId });
      for (const turn of turns) await queue.remove(conversationJobId(turn.id));
    }
    await dataSource.getRepository(User).delete([rina.id, dimas.id]);
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  describe('the /start gate (F01 §4.7)', () => {
    it('invites an unknown account to sign up on the web', async () => {
      await handle(inbound(chat(), '/start'));

      expect(adapter.texts).toEqual([GATEWAY_COPY.signUpGate]);
    });

    /** Without this, anyone who finds the bot username can spend the AI budget. */
    it('stores nothing and answers nothing to an unknown account that just talks', async () => {
      const message = inbound(chat(), 'ingetin besok jam 9 meeting');

      await handle(message);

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

      await handle(inbound(stranger, '/start'));
      await handle(inbound(stranger, '/start'));
      await handle(inbound(stranger, 'halo?'));

      expect(adapter.sent).toHaveLength(1);
    });

    it('binds a stranger chat to no account at all', async () => {
      const stranger = chat();

      await handle(inbound(stranger, '/start'));

      expect(await linking.identify('telegram', stranger)).toBeNull();
    });

    /** A WhatsApp number is a real phone number: never answer a stranger there. */
    it('stays silent to an unlinked WhatsApp number', async () => {
      const whatsapp = new FakeAdapter('whatsapp');
      registry.register(whatsapp);
      const message: InboundMessage = {
        ...inbound(`${Date.now()}@c.us`, 'halo, ini siapa?'),
        channel: 'whatsapp',
      };

      await handle(message);

      expect(whatsapp.sent).toHaveLength(0);
      const stored = await dataSource
        .getRepository(Message)
        .countBy({ channelMessageId: message.channelMessageId });
      expect(stored).toBe(0);
    });
  });

  describe('linking through a deep link', () => {
    it('links the account and welcomes the user', async () => {
      const { code } = await linking.offerTelegram(rina.id);
      const telegramChat = chat();

      await handle(inbound(telegramChat, `/start ${code}`));

      // The default persona is Sobat, and the welcome is written in it.
      expect(adapter.texts[0]).toContain(
        'Hai, aku satsy. Akun kamu udah nyambung',
      );
      const link = await linking.identify('telegram', telegramChat);
      expect(link?.userId).toBe(rina.id);
    });

    it('does not ask a Telegram user to save a contact', async () => {
      const { code } = await linking.offerTelegram(rina.id);

      await handle(inbound(chat(), `/start ${code}`));

      expect(adapter.texts).toHaveLength(1);
    });

    /** A saved contact makes reminders from a bare phone number easy to trust. */
    it('asks a newly linked WhatsApp user to save the number', async () => {
      const whatsapp = new FakeAdapter('whatsapp');
      registry.register(whatsapp);
      // WhatsApp needs a paid plan; redeeming refuses a free account.
      await dataSource.getRepository(User).update(rina.id, {
        plan: 'max',
        planExpiresAt: new Date(Date.now() + 30 * 86_400_000),
      });
      const { code } = await moduleRef
        .get(ChannelLinkCodesRepository)
        .issue(rina.id, 'whatsapp', whatsappLinkCode(), expiryFromNow(15));

      await handle({
        ...inbound(`${Date.now()}@c.us`, code),
        channel: 'whatsapp',
      });

      expect(whatsapp.texts).toHaveLength(3);
      expect(whatsapp.texts[0]).toContain('Akun kamu udah nyambung');
      expect(whatsapp.texts[1]).toBe(GATEWAY_COPY.saveContact);
      expect(whatsapp.sent[2]?.message.ownContactCard).toEqual({
        name: 'satsy',
      });
      // Three replies to one message: each needs its own key, or one is dropped.
      const keys = whatsapp.sent.map((entry) => entry.message.idempotencyKey);
      expect(new Set(keys).size).toBe(3);
    });

    it('sends an expired code back to the web for a new one', async () => {
      await handle(inbound(chat(), '/start lnk_nonexistent'));

      expect(adapter.texts).toEqual([GATEWAY_COPY.linkCodeRejected]);
    });

    /** F01 §5: refuse, and never move the identity quietly. */
    it('refuses a chat that already belongs to another account', async () => {
      const taken = chat();
      const first = await linking.offerTelegram(dimas.id);
      await handle(inbound(taken, `/start ${first.code}`));

      const second = await linking.offerTelegram(rina.id);
      await handle(inbound(taken, `/start ${second.code}`));

      expect(adapter.texts.at(-1)).toBe(GATEWAY_COPY.linkTakenByAnotherAccount);
      expect((await linking.identify('telegram', taken))?.userId).toBe(
        dimas.id,
      );
    });

    it('tells an already-linked chat that it is already linked', async () => {
      const { code } = await linking.offerTelegram(rina.id);
      const telegramChat = chat();
      await handle(inbound(telegramChat, `/start ${code}`));

      await handle(inbound(telegramChat, '/start'));

      expect(adapter.texts.at(-1)).toBe(GATEWAY_COPY.alreadyLinked);
    });
  });

  describe('a message from a linked account', () => {
    let telegramChat: string;

    beforeEach(async () => {
      telegramChat = chat();
      const { code } = await linking.offerTelegram(rina.id);
      await handle(inbound(telegramChat, `/start ${code}`));
      adapter.sent.length = 0;
    });

    it('stores the message, answers, and records what the turn cost', async () => {
      agentReplies.push('Oke, besok jam 9 aku ingetin bayar listrik.');

      await handle(inbound(telegramChat, 'ingetin besok jam 9 bayar listrik'));

      const stored = await dataSource
        .getRepository(Message)
        .find({ where: { userId: rina.id }, order: { createdAt: 'ASC' } });

      expect(
        stored.map((message) => [message.direction, message.content]),
      ).toEqual([
        ['inbound', 'ingetin besok jam 9 bayar listrik'],
        ['outbound', 'Oke, besok jam 9 aku ingetin bayar listrik.'],
      ]);

      // Cost per user is a daily business metric, so it rides with the message.
      expect(stored[1]).toMatchObject({
        model: 'gpt-4o-mini',
        tokensIn: 120,
        tokensOut: 30,
        cacheReadTokens: 96,
      });
    });

    /** A tapped button is deterministic — spending a model call on it is waste. */
    describe('the buttons on a reminder', () => {
      let itemId: string;

      beforeEach(async () => {
        const owner = await dataSource
          .getRepository(User)
          .findOneByOrFail({ id: rina.id });
        const item = await items.create(owner, {
          kind: 'reminder',
          title: 'bayar listrik',
          dueAt: new Date(Date.now() + 3_600_000).toISOString(),
        });
        itemId = item.id;
        adapter.sent.length = 0;
      });

      it('completes the item without asking the model', async () => {
        await handle(inbound(telegramChat, `done:${itemId}`));

        expect(adapter.texts).toEqual([GATEWAY_COPY.itemDone]);
        expect(
          (await dataSource.getRepository(Item).findOneByOrFail({ id: itemId }))
            .status,
        ).toBe('done');
      });

      it('snoozes the item without asking the model', async () => {
        await handle(inbound(telegramChat, `snooze1h:${itemId}`));

        // The new time in the user's own zone, not "satu jam lagi": a button
        // answer is read later than it is sent, and by then a relative phrase
        // no longer points anywhere (F09-usulan §4.7).
        expect(adapter.texts[0]).toMatch(/aku colek lagi \d{2}\.\d{2}\./);
        expect(
          (await dataSource.getRepository(Item).findOneByOrFail({ id: itemId }))
            .status,
        ).toBe('snoozed');
      });

      it('says so when the item is already gone', async () => {
        await items.remove(rina.id, itemId);

        await handle(inbound(telegramChat, `done:${itemId}`));

        expect(adapter.texts).toEqual([GATEWAY_COPY.itemGone]);
      });

      /** Ownership again: another account's item is missing, not forbidden. */
      it('does not act on a button belonging to someone else', async () => {
        const dimasChat = chat();
        const { code } = await linking.offerTelegram(dimas.id);
        await handle(inbound(dimasChat, `/start ${code}`));
        adapter.sent.length = 0;

        await handle(inbound(dimasChat, `done:${itemId}`));

        expect(adapter.texts).toEqual([GATEWAY_COPY.itemGone]);
        expect(
          (await dataSource.getRepository(Item).findOneByOrFail({ id: itemId }))
            .status,
        ).toBe('active');
      });
    });

    /**
     * Telegram redelivers updates after a restart and WAHA retries failed
     * webhooks, so the same message arriving twice is expected (F12 §7).
     */
    it('ignores a redelivered message instead of storing it twice', async () => {
      const message = inbound(telegramChat, 'sekali saja');

      await handle(message);
      await handle(message);

      const stored = await dataSource
        .getRepository(Message)
        .count({ where: { userId: rina.id, direction: 'inbound' } });
      expect(stored).toBe(1);
    });

    it('ignores the old channel after the user selects WhatsApp', async () => {
      await dataSource.getRepository(User).update(rina.id, { primaryChannel: 'whatsapp' });
      await gateway.handle(inbound(telegramChat, 'do not process this'));
      expect(adapter.texts).toEqual([]);
      expect(await moduleRef.get(ConversationsRepository).firstPending(rina.id)).toBeNull();
    });

    it('drops a queued reply if the active channel changed before delivery', async () => {
      await gateway.handle(inbound(telegramChat, 'pending message that should never be delivered'));
      const turns = moduleRef.get(ConversationsRepository);
      const turn = await turns.firstPending(rina.id);
      expect(turn).not.toBeNull();
      await dataSource.getRepository(User).update(rina.id, { primaryChannel: 'whatsapp' });
      await moduleRef.get(ConversationWorker).run({ userId: rina.id, turnId: turn!.id });
      expect(adapter.texts).toEqual([]);
      expect((await turns.findOneOrFail(rina.id, { id: turn!.id })).completedAt).not.toBeNull();
    });

    it('stops processing once the channel is unlinked', async () => {
      const link = await linking.identify('telegram', telegramChat);
      await linking.unlink(rina.id, link!.id);
      adapter.sent.length = 0;

      await handle(inbound(telegramChat, 'masih bisa?'));

      expect(adapter.texts).toEqual([]);
    });
  });
});
