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
  Attachment,
  Item,
  Message,
  User,
} from '../src/database/entities/index.js';
import { ENERGY_COPY } from '../src/modules/energy/energy.copy.js';
import { INGEST_COPY } from '../src/modules/ingest/ingest.copy.js';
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
import {
  BATCHING,
  ConversationWorker,
} from '../src/modules/conversations/conversation-worker.service.js';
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
  readonly typed: string[] = [];
  async typing(to: string) {
    this.typed.push(to);
  }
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
  /**
   * A message is answered once the user has stopped typing, so every run here
   * starts by letting that pause pass. Batching itself is tested on its own,
   * further down.
   */
  const run = (turn: AgentTurn) => {
    vi.setSystemTime(new Date(Date.now() + BATCHING.maxMs + 1000));

    return worker.run({ userId: turn.userId, turnId: turn.id });
  };

  /**
   * Ages everything accepted so far out of the batching window, so the next
   * message is a new thought rather than a continuation of the last one.
   */
  const apart = () =>
    source.query(
      `UPDATE agent_turns SET created_at = created_at - interval '1 minute' WHERE user_id = $1`,
      [user.id],
    );
  const newUser = async () =>
    source.getRepository(User).save(
      source.getRepository(User).create({
        googleSub: `test-${randomUUID()}`,
        email: 'conversation@example.test',
        // Free has no monthly energy (F11 §2), and these tests are about the
        // message path, not the meter: a paid plan with no end lets the model
        // answer. Tests about running out set the plan back to Free.
        plan: 'pro',
        planExpiresAt: null,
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
    vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ['Date'] });
    adapter = new FakeAdapter();
    moduleRef.get(ChannelRegistry).register(adapter);
    user = await newUser();
    other = await newUser();
    chat = randomUUID();
    await link(user, chat);
  });
  afterEach(async () => {
    vi.useRealTimers();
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
    await apart();
    const second = await accept('ubah jadi jam 10');
    await apart();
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
    expect(respond.mock.calls[1][0].now).toEqual(
      (await turns.findOneOrFail(user.id, { id: second.id })).createdAt,
    );
  });

  it('retries delivery from the saved reply without executing tools again', async () => {
    respond.mockImplementation(async (request) => {
      await items.create(request.user, { kind: 'task', title: 'satu tugas' });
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
    await apart();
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
    await apart();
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
    // A video: voice notes, photos, PDFs and links are all read by the ingest
    // worker now, and a video still is not (F02 §4).
    const message = {
      ...inbound(''),
      text: undefined,
      media: [{ id: 'clip', kind: 'video' as const }],
    };
    await gateway.handle(message);
    const turn = await turns.findOneOrFail(user.id, {
      channelMessageId: message.channelMessageId,
    });
    await run(turn);
    expect(respond).not.toHaveBeenCalled();
    expect(adapter.sent[0].text).toContain('pesan teks');
  });

  it('says "out of energy" in full once a day, then one line, for text and files alike (SAT-1)', async () => {
    // Free has no monthly energy (F11 §2).
    await source.getRepository(User).update(user.id, { plan: 'free' });
    const spent = () =>
      source.query<{ spent: number }[]>(
        'SELECT spent FROM energy_usage WHERE user_id = $1',
        [user.id],
      );
    const photo = async () => {
      const message = {
        ...inbound(''),
        text: undefined,
        media: [{ id: `photo-${randomUUID()}`, kind: 'image' as const }],
      };
      await gateway.handle(message);
      const turn = await turns.findOneOrFail(user.id, {
        channelMessageId: message.channelMessageId,
      });
      // What the ingest worker writes when it refuses a file for want of
      // energy, before any download.
      await source.getRepository(Attachment).save({
        userId: user.id,
        sourceMessageId: turn.inboundMessageId,
        channelMediaId: message.media[0]!.id,
        filename: 'photo.jpg',
        mimeType: 'image/jpeg',
        extractionStatus: 'skipped',
        extractionError: 'energy',
      });
      return turn;
    };

    // AC1: the first message of the day gets the full refusal.
    await run(await accept('catat beli susu'));
    expect(adapter.sent.at(-1)?.text).toBe(ENERGY_COPY.empty('free', ''));

    // AC2: the next one the same day gets one short line, never silence.
    await apart();
    await run(await accept('ingatkan bayar listrik'));
    expect(adapter.sent.at(-1)?.text).toBe(ENERGY_COPY.stillEmpty('free', ''));

    // AC4: a photo after a refused text shares the same record.
    await apart();
    await run(await photo());
    expect(adapter.sent.at(-1)?.text).toBe(ENERGY_COPY.stillEmpty('free', ''));
    expect(adapter.sent).toHaveLength(3);

    // AC3: the next day starts over, and a file gets its own full wording.
    vi.setSystemTime(new Date(Date.now() + 86_400_000));
    await apart();
    await run(await photo());
    expect(adapter.sent.at(-1)?.text).toBe(INGEST_COPY.fileEnergy);

    // AC5: none of it asked the model or spent energy.
    expect(respond).not.toHaveBeenCalled();
    expect((await spent())[0]?.spent ?? 0).toBe(0);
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

  describe('messages that arrive in a burst', () => {
    /** Straight to the worker: no clock advance, so the pause has not passed yet. */
    const now = (turn: AgentTurn) =>
      worker.run({ userId: turn.userId, turnId: turn.id });

    it('answers three fragments once, as one thought', async () => {
      const first = await accept('besok');
      await accept('jam 10');
      await accept('meeting sama Pak Budi');

      await run(first);

      expect(respond).toHaveBeenCalledTimes(1);
      expect(respond.mock.calls[0][0].text).toBe(
        'besok\njam 10\nmeeting sama Pak Budi',
      );
      expect(adapter.sent).toHaveLength(1);

      // All three are finished, and only the one that was answered carries the
      // reply — which is what stops the other two being delivered again.
      const all = await turns.find(user.id);
      expect(all).toHaveLength(3);
      expect(all.every((turn) => turn.completedAt)).toBe(true);
      expect(all.filter((turn) => turn.reply)).toHaveLength(1);
    });

    it('waits while the user is still typing', async () => {
      const turn = await accept('besok');

      expect(await now(turn)).toBe('waiting');
      expect(respond).not.toHaveBeenCalled();
      expect(adapter.sent).toHaveLength(0);
    });

    it('does not make a finished sentence wait for a pause', async () => {
      const turn = await accept(
        'ingetin besok pagi telpon dokter gigi sebelum jam sembilan',
      );

      expect(await now(turn)).toBe('done');
      expect(adapter.sent).toHaveLength(1);
    });

    it('answers a button press immediately, and never merges it', async () => {
      const item = await items.create(user, {
        kind: 'reminder',
        title: 'bayar listrik',
        dueAt: new Date(Date.now() + 3_600_000).toISOString(),
      });
      const turn = await accept(`done:${item.id}`);

      expect(await now(turn)).toBe('done');
      expect(respond).not.toHaveBeenCalled();
      // The reply follows the user's persona (f5fb38a); a new account has
      // the default one, `ramah` (user-preference.entity.ts).
      expect(adapter.sent[0].text).toBe(GATEWAY_COPY.actionDone('ramah'));
    });

    it('apologises once for the whole burst when the model will not answer', async () => {
      respond.mockRejectedValue(new Error('model unavailable'));
      const first = await accept('besok');
      await accept('jam 10');

      await expect(run(first)).rejects.toThrow('model unavailable');
      await expect(run(first)).rejects.toThrow('model unavailable');
      await run(first);

      expect(adapter.sent).toHaveLength(1);
      expect(adapter.sent[0].text).toBe(GATEWAY_COPY.agentUnavailable);
      const all = await turns.find(user.id);
      expect(all.every((turn) => turn.completedAt)).toBe(true);
    });

    it('keeps the fragments in the history of the turns that follow', async () => {
      const first = await accept('besok');
      await accept('jam 10 ya');
      await run(first);
      await apart();
      const later = await accept('ubah jadi jam 11');

      await run(later);

      expect(respond.mock.calls[1][0].history).toEqual([
        { role: 'user', content: 'besok' },
        { role: 'user', content: 'jam 10 ya' },
        { role: 'assistant', content: 'Balasan besok\njam 10 ya' },
      ]);
    });
  });
});
