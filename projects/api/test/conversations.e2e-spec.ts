import { randomUUID } from 'node:crypto';
import { getQueueToken } from '@nestjs/bullmq';
import { ConfigModule } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import { DelayedError, Queue, Worker } from 'bullmq';
import { DataSource } from 'typeorm';
import { configuration } from '../src/config/configuration.js';
import { validateEnv } from '../src/config/env.validation.js';
import { DatabaseModule } from '../src/database/database.module.js';
import {
  AgentTurn,
  Item,
  Message,
  User,
} from '../src/database/entities/index.js';
import {
  AgentService,
  type AgentRequest,
  type AgentReply,
} from '../src/modules/agent/agent.service.js';
import { ChannelLinkingService } from '../src/modules/channels/channel-linking.service.js';
import { ConversationsWorkerModule } from '../src/modules/conversations/conversations-worker.module.js';
import {
  ConversationsRepository,
  HISTORY_CHARACTERS,
} from '../src/modules/conversations/conversations.repository.js';
import { ConversationWorker } from '../src/modules/conversations/conversation-worker.service.js';
import { ConversationProcessor } from '../src/modules/conversations/conversation.processor.js';
import { ConversationRecovery } from '../src/modules/conversations/conversation.recovery.js';
import {
  ConversationQueue,
  CONVERSATION_JOB,
  conversationJobId,
} from '../src/modules/conversations/conversation-queue.service.js';
import { GatewayService } from '../src/modules/gateway/gateway.service.js';
import { ChannelRegistry } from '../src/modules/gateway/channel-registry.js';
import { GATEWAY_COPY } from '../src/modules/gateway/gateway.copy.js';
import type {
  ChannelAdapter,
  InboundMessage,
  OutboundMessage,
  SendResult,
} from '../src/modules/gateway/channel-adapter.js';
import { ItemsService } from '../src/modules/items/items.service.js';
import { ReminderSchedulerService } from '../src/modules/reminders/reminder-scheduler.service.js';
import { reminderJobId } from '../src/modules/reminders/reminder-job.js';
import {
  AGENT_QUEUE,
  REMINDERS_QUEUE,
} from '../src/modules/queue/queue.module.js';

const reply = (text: string): AgentReply => ({
  text,
  model: 'test',
  toolCalls: 0,
  usage: {
    inputTokens: 10,
    outputTokens: 5,
    cachedTokens: 0,
    reasoningTokens: 0,
  },
});

class FakeAdapter implements ChannelAdapter {
  readonly channel = 'telegram' as const;
  readonly sent: OutboundMessage[] = [];
  readonly keys = new Set<string>();
  offline = false;
  async start() {}
  async stop() {}
  async fetchMedia() {
    return Buffer.alloc(0);
  }
  async health() {
    return { channel: this.channel, connected: !this.offline };
  }
  async send(_to: string, message: OutboundMessage): Promise<SendResult> {
    if (this.offline) throw new Error('delivery offline');
    if (this.keys.has(message.idempotencyKey))
      return { channelMessageId: '', deduplicated: true };
    this.keys.add(message.idempotencyKey);
    this.sent.push(message);
    return { channelMessageId: randomUUID(), deduplicated: false };
  }
}

describe('Durable conversations (e2e)', () => {
  let moduleRef: TestingModule;
  let source: DataSource;
  let turns: ConversationsRepository;
  let worker: ConversationWorker;
  let gateway: GatewayService;
  let linking: ChannelLinkingService;
  let items: ItemsService;
  let queue: Queue;
  let adapter: FakeAdapter;
  let user: User;
  let other: User;
  let chat: string;
  const respond = vi.fn<(request: AgentRequest) => Promise<AgentReply>>();

  const inbound = (text: string, channelUserId = chat): InboundMessage => ({
    channel: 'telegram',
    channelUserId,
    channelMessageId: randomUUID(),
    receivedAt: new Date(),
    text,
    raw: {},
  });
  const accept = async (text: string): Promise<AgentTurn> => {
    const message = inbound(text);
    await gateway.handle(message);
    return turns.findOneOrFail(user.id, {
      channelMessageId: message.channelMessageId,
    });
  };
  const run = (turn: AgentTurn) =>
    worker.run({ userId: turn.userId, turnId: turn.id });
  const newUser = async () =>
    source.getRepository(User).save(
      source.getRepository(User).create({
        googleSub: `test-${randomUUID()}`,
        email: 'conversation@example.test',
      }),
    );
  const link = async (owner: User, address: string) => {
    const { code } = await linking.offerTelegram(owner.id);
    await linking.redeem({ code, channel: 'telegram', channelUserId: address });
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
        ConversationsWorkerModule,
      ],
    })
      .overrideProvider(AgentService)
      .useValue({ isConfigured: true, respond })
      .compile();
    source = moduleRef.get(DataSource);
    turns = moduleRef.get(ConversationsRepository);
    worker = moduleRef.get(ConversationWorker);
    gateway = moduleRef.get(GatewayService);
    linking = moduleRef.get(ChannelLinkingService);
    items = moduleRef.get(ItemsService);
    queue = moduleRef.get<Queue>(getQueueToken(AGENT_QUEUE));
  });
  beforeEach(async () => {
    respond
      .mockReset()
      .mockImplementation(async (request) => reply(`Balasan ${request.text}`));
    adapter = new FakeAdapter();
    moduleRef.get(ChannelRegistry).register(adapter);
    user = await newUser();
    other = await newUser();
    chat = randomUUID();
    await link(user, chat);
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    for (const owner of [user, other]) {
      for (const turn of await turns.find(owner.id))
        await queue.remove(conversationJobId(turn.id));
      for (const item of await source
        .getRepository(Item)
        .find({ where: { userId: owner.id }, withDeleted: true })) {
        await moduleRef.get(ReminderSchedulerService).cancel(item.id);
      }
      await source.getRepository(User).delete(owner.id);
    }
  });
  afterAll(async () => {
    await moduleRef.close();
  });

  it('atomically deduplicates concurrent deliveries and only enqueues at ingress', async () => {
    const message = inbound('sekali');
    await Promise.all(Array.from({ length: 8 }, () => gateway.handle(message)));
    expect(
      await source.getRepository(Message).countBy({ userId: user.id }),
    ).toBe(1);
    const accepted = await turns.find(user.id);
    expect(accepted).toHaveLength(1);
    expect(await queue.getJob(conversationJobId(accepted[0].id))).toBeDefined();
    expect(respond).not.toHaveBeenCalled();
    expect(adapter.sent).toHaveLength(0);
    await run(accepted[0]);
    await gateway.handle(message);
    await run(accepted[0]);
    expect(respond).toHaveBeenCalledTimes(1);
    expect(adapter.sent).toHaveLength(1);
  });

  it('distinguishes the same message ID across channels, chats and owners', async () => {
    const message = inbound('id sama');
    await turns.accept(user.id, message);
    await turns.accept(user.id, { ...message, channel: 'whatsapp' });
    await turns.accept(user.id, {
      ...message,
      channelUserId: 'different-chat',
    });
    await turns.accept(other.id, message);
    expect(await turns.count(user.id)).toBe(3);
    expect(await turns.count(other.id)).toBe(1);
  });

  it('enforces FIFO and supplies earlier replies even when later messages arrived first', async () => {
    const first = await accept('ingatkan besok jam 9');
    const second = await accept('ubah jadi jam 10');
    await accept('pesan masa depan');
    await turns.accept(
      other.id,
      inbound('rahasia pengguna lain', 'other-chat'),
    );
    expect(await run(second)).toBe('waiting');
    expect(respond).not.toHaveBeenCalled();
    await run(first);
    await run(second);
    expect(respond.mock.calls[1][0].history).toEqual([
      { role: 'user', content: 'ingatkan besok jam 9' },
      { role: 'assistant', content: 'Balasan ingatkan besok jam 9' },
    ]);
    expect(respond.mock.calls[1][0].now).toEqual(second.createdAt);
  });

  it('retries delivery from the saved reply without executing tools again', async () => {
    respond.mockImplementation(async (request) => {
      await items.create(request.user, { kind: 'note', title: 'satu catatan' });
      return reply('Tersimpan.');
    });
    const turn = await accept('simpan');
    adapter.offline = true;
    await expect(run(turn)).rejects.toThrow('delivery offline');
    const prepared = await turns.findOneOrFail(user.id, { id: turn.id });
    expect(prepared.reply?.text).toBe('Tersimpan.');
    expect(prepared.completedAt).toBeNull();
    expect((await items.list(user.id, {}))[1]).toBe(1);
    adapter.offline = false;
    await run(turn);
    await run(turn);
    expect(respond).toHaveBeenCalledTimes(1);
    expect((await items.list(user.id, {}))[1]).toBe(1);
    expect(adapter.sent).toHaveLength(1);
  });

  it('rolls back partial tool effects and does not publish their reminder jobs', async () => {
    let createdId = '';
    respond.mockImplementation(async (request) => {
      const item = await items.create(request.user, {
        kind: 'reminder',
        title: 'atomik',
        dueAt: new Date(Date.now() + 3_600_000).toISOString(),
      });
      createdId = item.id;
      throw new Error('model disconnected after tool');
    });
    const turn = await accept('ingatkan');
    await expect(run(turn)).rejects.toThrow('model disconnected');
    expect((await items.list(user.id, {}))[1]).toBe(0);
    const reminders = moduleRef.get<Queue>(getQueueToken(REMINDERS_QUEUE));
    expect(await reminders.getJob(reminderJobId(createdId))).toBeUndefined();
    expect(
      (await turns.findOneOrFail(user.id, { id: turn.id })).reply,
    ).toBeNull();
    respond.mockImplementation(async (request) => {
      const item = await items.create(request.user, {
        kind: 'reminder',
        title: 'atomik',
        dueAt: new Date(Date.now() + 3_600_000).toISOString(),
      });
      createdId = item.id;
      return reply('Tersimpan.');
    });
    await run(turn);
    expect((await items.list(user.id, {}))[1]).toBe(1);
    expect(await reminders.getJob(reminderJobId(createdId))).toBeDefined();
  });

  it('bounds model retries, sends a fallback, then lets the next turn proceed', async () => {
    respond.mockRejectedValue(new Error('model unavailable'));
    const first = await accept('pertama');
    const second = await accept('kedua');
    await expect(run(first)).rejects.toThrow('model unavailable');
    await expect(run(first)).rejects.toThrow('model unavailable');
    expect(await run(second)).toBe('waiting');
    await run(first);
    await run(first);
    expect(respond).toHaveBeenCalledTimes(3);
    expect(adapter.sent[0].text).toBe(GATEWAY_COPY.agentUnavailable);
    respond.mockResolvedValue(reply('Lanjut.'));
    expect(await run(second)).toBe('done');
  });

  it('serializes the same user across workers without blocking another user', async () => {
    let release!: () => void;
    let entered!: () => void;
    const blocked = new Promise<void>((resolve) => {
      release = resolve;
    });
    const started = new Promise<void>((resolve) => {
      entered = resolve;
    });
    respond.mockImplementation(async (request) => {
      if (request.user.id === user.id) {
        entered();
        await blocked;
      }
      return reply('oke');
    });
    const first = await accept('pelan');
    const second = await accept('setelahnya');
    const otherChat = randomUUID();
    await link(other, otherChat);
    const independent = await turns.accept(
      other.id,
      inbound('bebas', otherChat),
    );
    const processing = run(first);
    try {
      await started;
      expect(await run(first)).toBe('waiting');
      expect(await run(second)).toBe('waiting');
      expect(await run(independent)).toBe('done');
    } finally {
      release();
      await processing;
    }
    expect(await run(second)).toBe('done');
  });

  it('republishes a committed inbox entry after the Redis handoff is lost', async () => {
    const turn = await turns.accept(user.id, inbound('pulihkan'));
    expect(await queue.getJob(conversationJobId(turn.id))).toBeUndefined();
    // Restrict the sweep to this test account; never recover a local user's work.
    vi.spyOn(turns, 'pendingPage')
      .mockResolvedValueOnce([turn])
      .mockResolvedValue([]);
    const recovery = new ConversationRecovery(
      turns,
      moduleRef.get(ConversationQueue),
    );
    await recovery.recover();
    expect(await queue.getJob(conversationJobId(turn.id))).toBeDefined();
    await run(turn);
    expect(adapter.sent).toHaveLength(1);
  });

  it('defers out-of-order BullMQ jobs without using a retry attempt', async () => {
    await accept('pertama');
    const second = await accept('kedua');
    const name = `conversation-test-${randomUUID()}`;
    const isolated = new Queue(name, { connection: queue.opts.connection });
    const consumer = new Worker(name, undefined, {
      connection: queue.opts.connection,
      autorun: false,
    });
    try {
      await isolated.add(CONVERSATION_JOB, {
        userId: user.id,
        turnId: second.id,
      });
      const token = randomUUID();
      const job = (await consumer.getNextJob(token))!;
      await expect(
        moduleRef.get(ConversationProcessor).process(job, token),
      ).rejects.toBeInstanceOf(DelayedError);
      expect(await job.getState()).toBe('delayed');
      expect(job.attemptsMade).toBe(0);
      expect(respond).not.toHaveBeenCalled();
    } finally {
      await consumer.close();
      await isolated.obliterate({ force: true });
      await isolated.close();
    }
  });

  it('does not process or deliver private content after unlinking', async () => {
    const turn = await accept('privat');
    const channel = await linking.identify('telegram', chat);
    await linking.unlink(user.id, channel!.id);
    expect(await run(turn)).toBe('done');
    expect(respond).not.toHaveBeenCalled();
    expect(adapter.sent).toHaveLength(0);
  });

  it('answers unsupported media without spending a model call', async () => {
    const message = {
      ...inbound(''),
      text: undefined,
      media: [{ id: 'photo', kind: 'image' as const }],
    };
    await gateway.handle(message);
    const turn = await turns.findOneOrFail(user.id, {
      channelMessageId: message.channelMessageId,
    });
    await run(turn);
    expect(respond).not.toHaveBeenCalled();
    expect(adapter.sent[0].text).toContain('pesan teks');
  });

  it('retains pre-inbox history within the same user boundary', async () => {
    const messages = source.getRepository(Message);
    const before = new Date(Date.now() - 60_000);
    await messages.save([
      messages.create({
        userId: user.id,
        channel: 'telegram',
        direction: 'inbound',
        role: 'user',
        content: 'pesan lama',
        createdAt: before,
      }),
      messages.create({
        userId: user.id,
        channel: 'telegram',
        direction: 'outbound',
        role: 'assistant',
        content: 'jawaban lama',
        createdAt: new Date(before.getTime() + 1000),
      }),
      messages.create({
        userId: other.id,
        channel: 'telegram',
        direction: 'inbound',
        role: 'user',
        content: 'rahasia lain',
        createdAt: before,
      }),
    ]);
    const current = await accept('lanjutkan');
    await run(current);
    expect(respond.mock.calls[0][0].history).toEqual([
      { role: 'user', content: 'pesan lama' },
      { role: 'assistant', content: 'jawaban lama' },
    ]);
  });

  it('rechecks linkage when the channel is unlinked during model processing', async () => {
    let entered!: () => void;
    let release!: () => void;
    const started = new Promise<void>((resolve) => {
      entered = resolve;
    });
    const blocked = new Promise<void>((resolve) => {
      release = resolve;
    });
    respond.mockImplementation(async () => {
      entered();
      await blocked;
      return reply('privat');
    });
    const turn = await accept('rahasia');
    const processing = run(turn);
    try {
      await started;
      const channel = await linking.identify('telegram', chat);
      await linking.unlink(user.id, channel!.id);
    } finally {
      release();
      await processing;
    }
    expect(adapter.sent).toHaveLength(0);
    expect(
      (await turns.findOneOrFail(user.id, { id: turn.id })).completedAt,
    ).not.toBeNull();
  });

  it('keeps history bounded and never includes current or another user input', async () => {
    for (let index = 0; index < 24; index += 1) {
      const turn = await turns.accept(
        user.id,
        inbound(`lama-${index} ${'x'.repeat(800)}`),
      );
      await turns.update(
        user.id,
        { id: turn.id },
        { reply: reply(`jawaban-${index}`), completedAt: new Date() },
      );
    }
    await turns.accept(other.id, inbound('RAHASIA', 'elsewhere'));
    const current = await accept('sekarang');
    const history = await turns.history(current);
    expect(history.length).toBeGreaterThan(0);
    expect(history.length).toBeLessThanOrEqual(40);
    expect(
      history.reduce((sum, message) => sum + message.content.length, 0),
    ).toBeLessThanOrEqual(HISTORY_CHARACTERS);
    expect(JSON.stringify(history)).not.toContain('RAHASIA');
    expect(JSON.stringify(history)).not.toContain('sekarang');
    expect(history.at(-1)?.content).toBe('jawaban-23');
  });
});
