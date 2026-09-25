import { createHash, randomUUID } from 'node:crypto';
import { getQueueToken } from '@nestjs/bullmq';
import { ConfigModule } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import { Queue } from 'bullmq';
import { DataSource } from 'typeorm';
import { configuration } from '../src/config/configuration.js';
import { validateEnv } from '../src/config/env.validation.js';
import { DatabaseModule } from '../src/database/database.module.js';
import {
  AgentTurn,
  Attachment,
  EMBEDDING_DIMENSIONS,
  Item,
  Memory,
  EnergyUsage,
  User,
} from '../src/database/entities/index.js';
import {
  AgentService,
  type AgentReply,
  type AgentRequest,
} from '../src/modules/agent/agent.service.js';
import { ChannelLinkingService } from '../src/modules/channels/channel-linking.service.js';
import { ConversationsRepository } from '../src/modules/conversations/conversations.repository.js';
import { ConversationsWorkerModule } from '../src/modules/conversations/conversations-worker.module.js';
import { ConversationWorker } from '../src/modules/conversations/conversation-worker.service.js';
import { conversationJobId } from '../src/modules/conversations/conversation-queue.service.js';
import { ObjectStorage } from '../src/modules/attachments/object-storage.js';
import { ItemsService } from '../src/modules/items/items.service.js';
import { Embedder } from '../src/modules/memories/embedder.js';
import type {
  ChannelAdapter,
  InboundMessage,
  OutboundMessage,
  SendResult,
} from '../src/modules/gateway/channel-adapter.js';
import { ChannelRegistry } from '../src/modules/gateway/channel-registry.js';
import { GatewayService } from '../src/modules/gateway/gateway.service.js';
import { INGEST_COPY } from '../src/modules/ingest/ingest.copy.js';
import { ingestJobId } from '../src/modules/ingest/ingest-job.js';
import { IngestWorker } from '../src/modules/ingest/ingest.worker.service.js';
import { IngestWorkerModule } from '../src/modules/ingest/ingest-worker.module.js';
import { LinkReader } from '../src/modules/ingest/link-reader.js';
import { Transcriber } from '../src/modules/ingest/transcriber.js';
import {
  FileReader,
  type FileReadResult,
} from '../src/modules/ingest/file-reader.js';
import {
  AGENT_QUEUE,
  INGEST_QUEUE,
} from '../src/modules/queue/queue.module.js';
import { energyCycle } from '../src/modules/energy/energy.service.js';
import { PLAN_LIMITS } from '../src/modules/users/plan.js';

const AUDIO = Buffer.from('an indonesian voice note');
const SHA = createHash('sha256').update(AUDIO).digest('hex');
const TRANSCRIPT = 'ingetin besok pagi telpon dokter gigi';
const DURATION = 15;

const PDF = Buffer.from('%PDF-1.7 a vendor contract');
const PDF_SHA = createHash('sha256').update(PDF).digest('hex');
/**
 * Deliberately varied: chunks that say the same thing are merged on their way
 * into memory (F06 §5), so a contract of thirty identical clauses would prove
 * the wrong thing here.
 */
const CONTRACT = [
  'Pasal 1. Vendor menyediakan katering harian untuk kantor pusat di Jakarta Selatan.',
  'Pasal 2. Pembayaran dilakukan setiap tanggal sepuluh melalui transfer bank.',
  'Pasal 3. Menu mingguan diajukan paling lambat Jumat sore sebelum minggu berjalan.',
  'Pasal 4. Keterlambatan pengiriman lebih dari satu jam dikenakan potongan lima persen.',
  'Pasal 5. Perjanjian berlaku dua belas bulan dan berakhir 30 September 2027.',
  'Pasal 6. Perpanjangan harus disepakati tertulis paling lambat enam puluh hari sebelum berakhir.',
  'Pasal 7. Vendor menjamin kebersihan dapur sesuai standar BPOM dan siap diaudit.',
  'Pasal 8. Perselisihan diselesaikan lewat musyawarah, lalu arbitrase di BANI Jakarta.',
]
  .flatMap((clause) => [
    clause,
    `Penjelasan: ${clause.toLowerCase().replace('pasal', 'ketentuan')} Rincian teknis, tenggat, dan pihak yang bertanggung jawab dicantumkan pada lampiran terpisah yang menjadi bagian tidak terpisahkan dari perjanjian ini.`,
  ])
  .join('\n\n');

const PHOTO = Buffer.from('a photo of an electricity bill');
const PHOTO_SHA = createHash('sha256').update(PHOTO).digest('hex');
const EXTRACTED = [
  'Tagihan listrik PLN',
  'Pelanggan 5321 9087 4412',
  'Jumlah Rp385.000',
  'Jatuh tempo 20 September 2026',
].join('\n');
const fileRead = (
  extractedText: string,
  over: Partial<FileReadResult> = {},
): FileReadResult => ({
  extractedText,
  description: 'Tagihan listrik PLN sebesar Rp385.000.',
  detectedType: 'invoice',
  ...over,
});

/** Deterministic stand-in for the embedding model — see memories.e2e-spec.ts. */
class WordEmbedder extends Embedder {
  get isConfigured(): boolean {
    return true;
  }

  async embed(text: string): Promise<number[]> {
    const vector = Array.from<number>({ length: EMBEDDING_DIMENSIONS }).fill(0);

    for (const word of text.toLowerCase().split(/\W+/u).filter(Boolean)) {
      let hash = 0;

      for (const character of word) {
        hash = (hash * 31 + character.charCodeAt(0)) % EMBEDDING_DIMENSIONS;
      }

      vector[hash] += 1;
    }

    return vector;
  }
}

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
  bytes = AUDIO;
  async start() {}
  async stop() {}
  readonly typed: string[] = [];
  async typing(to: string) {
    this.typed.push(to);
  }
  async fetchMedia() {
    return this.bytes;
  }
  async health() {
    return { channel: this.channel, connected: true };
  }
  async send(_to: string, message: OutboundMessage): Promise<SendResult> {
    this.sent.push(message);
    return { channelMessageId: randomUUID(), deduplicated: false };
  }
}

class FakeStorage extends ObjectStorage {
  readonly objects = new Map<string, Buffer>();
  get isConfigured() {
    return true;
  }
  async put(key: string, body: Buffer) {
    this.objects.set(key, body);
  }
  async get(key: string) {
    return this.objects.get(key)!;
  }
  async signedUrl(key: string) {
    return `https://storage.test/${key}`;
  }
  async signedPutUrl(key: string) {
    return { url: `https://storage.test/${key}?upload=1`, headers: {} };
  }
  async stat(key: string) {
    const object = this.objects.get(key);
    return object ? { sizeBytes: object.byteLength, contentType: null } : null;
  }
  async copy(sourceKey: string, destinationKey: string) {
    this.objects.set(destinationKey, this.objects.get(sourceKey)!);
  }
  async remove(key: string) {
    this.objects.delete(key);
  }
}

describe('Voice note capture (e2e)', () => {
  let moduleRef: TestingModule;
  let source: DataSource;
  let gateway: GatewayService;
  let turns: ConversationsRepository;
  let conversations: ConversationWorker;
  let ingest: IngestWorker;
  let linking: ChannelLinkingService;
  let storage: FakeStorage;
  let adapter: FakeAdapter;
  let agentQueue: Queue;
  let ingestQueue: Queue;
  let user: User;
  let chat: string;
  let items: ItemsService;
  const respond = vi.fn<(request: AgentRequest) => Promise<AgentReply>>();
  const transcribe = vi.fn(async () => TRANSCRIPT);
  const read = vi.fn(async () => fileRead(EXTRACTED));
  const follow = vi.fn(async (url: string) => ({
    url,
    title: 'Harga satsy',
    description: 'Gratis buat mulai, Rp29.000 sebulan buat Pro.',
  }));

  const voiceNote = (): InboundMessage => ({
    channel: 'telegram',
    channelUserId: chat,
    channelMessageId: randomUUID(),
    receivedAt: new Date(),
    media: [
      {
        id: `file-${randomUUID()}`,
        kind: 'audio',
        mimeType: 'audio/ogg',
        sizeBytes: AUDIO.byteLength,
        durationSeconds: DURATION,
      },
    ],
    raw: {},
  });

  const photo = (): InboundMessage => ({
    ...voiceNote(),
    media: [
      {
        id: `file-${randomUUID()}`,
        kind: 'image',
        sizeBytes: PHOTO.byteLength,
      },
    ],
  });

  const document = (): InboundMessage => ({
    ...voiceNote(),
    media: [
      {
        id: `file-${randomUUID()}`,
        kind: 'document',
        mimeType: 'application/pdf',
        fileName: 'kontrak-vendor.pdf',
        sizeBytes: PDF.byteLength,
      },
    ],
  });

  const link = (text: string): InboundMessage => ({
    ...voiceNote(),
    media: undefined,
    text,
  });

  /** Everything that happens between "sent" and "answered", in order. */
  const spent = async (): Promise<number> =>
    (
      await source.getRepository(EnergyUsage).findOneBy({
        userId: user.id,
        period: energyCycle(user).period,
      })
    )?.spent ?? 0;

  const spendAll = () =>
    source.getRepository(EnergyUsage).save({
      userId: user.id,
      period: energyCycle(user).period,
      spent: PLAN_LIMITS.pro.energyPerMonth,
    });

  const capture = async (inbound = voiceNote()): Promise<AgentTurn> => {
    await gateway.handle(inbound);
    const turn = await turns.findOneOrFail(user.id, {
      channelMessageId: inbound.channelMessageId,
    });
    await ingest.run({ userId: user.id, messageId: turn.inboundMessageId });
    await conversations.run({ userId: user.id, turnId: turn.id });

    return turn;
  };

  beforeAll(async () => {
    storage = new FakeStorage();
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
        IngestWorkerModule,
      ],
    })
      .overrideProvider(AgentService)
      .useValue({ isConfigured: true, respond })
      .overrideProvider(ObjectStorage)
      .useValue(storage)
      .overrideProvider(Transcriber)
      .useValue({ isConfigured: true, transcribe })
      .overrideProvider(FileReader)
      .useValue({ isConfigured: true, read })
      .overrideProvider(LinkReader)
      .useValue({ read: follow })
      .overrideProvider(Embedder)
      .useClass(WordEmbedder)
      .compile();
    source = moduleRef.get(DataSource);
    gateway = moduleRef.get(GatewayService);
    turns = moduleRef.get(ConversationsRepository);
    conversations = moduleRef.get(ConversationWorker);
    ingest = moduleRef.get(IngestWorker);
    linking = moduleRef.get(ChannelLinkingService);
    items = moduleRef.get(ItemsService);
    agentQueue = moduleRef.get<Queue>(getQueueToken(AGENT_QUEUE));
    ingestQueue = moduleRef.get<Queue>(getQueueToken(INGEST_QUEUE));
  });

  beforeEach(async () => {
    respond
      .mockReset()
      .mockImplementation(async (request) => reply(`Balasan ${request.text}`));
    transcribe.mockReset().mockResolvedValue(TRANSCRIPT);
    read.mockReset().mockResolvedValue(fileRead(EXTRACTED));
    follow.mockClear();
    storage.objects.clear();
    adapter = new FakeAdapter();
    moduleRef.get(ChannelRegistry).register(adapter);
    user = await source.getRepository(User).save(
      source.getRepository(User).create({
        googleSub: `test-${randomUUID()}`,
        email: 'voice@example.test',
        // Pro, because F07 §5 only keeps the object itself for Pro. These
        // tests are about what ingestion does with a file; the free plan's
        // "read it but keep nothing" is covered in the worker's own spec.
        plan: 'pro',
      }),
    );
    chat = randomUUID();
    vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ['Date'] });
    const { code } = await linking.offerTelegram(user.id);
    await linking.redeem({ code, channel: 'telegram', channelUserId: chat });
  });

  afterEach(async () => {
    vi.useRealTimers();
    for (const turn of await turns.find(user.id)) {
      await agentQueue.remove(conversationJobId(turn.id));
      await ingestQueue.remove(ingestJobId(turn.inboundMessageId));
    }
    await source.getRepository(User).delete(user.id);
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  it('turns a voice note into text, stores the audio, and answers it like a typed message', async () => {
    const turn = await capture();

    expect(transcribe).toHaveBeenCalledTimes(1);
    expect(respond.mock.calls[0][0].text).toBe(TRANSCRIPT);
    expect(adapter.sent).toHaveLength(1);
    expect(adapter.sent[0].text).toBe(`Balasan ${TRANSCRIPT}`);

    const attachment = await source
      .getRepository(Attachment)
      .findOneByOrFail({ userId: user.id });
    expect(attachment).toMatchObject({
      sha256: SHA,
      storageKey: `attachments/${user.id}/${SHA}.ogg`,
      extractionStatus: 'done',
      extractedText: TRANSCRIPT,
      durationSeconds: DURATION,
      sourceMessageId: turn.inboundMessageId,
    });
    expect(storage.objects.get(attachment.storageKey!)).toEqual(AUDIO);

    // The transcript is on the message, which is what makes it searchable and
    // what lets the next turn read it as history.
    const answered = await turns.findOneOrFail(
      user.id,
      { id: turn.id },
      { relations: { inboundMessage: true } },
    );
    expect(answered.inboundMessage!.content).toBe(TRANSCRIPT);
    expect(answered.completedAt).not.toBeNull();

    // Heard and answered is one energy, not two.
    expect(await spent()).toBe(1);
  });

  it('shows it is busy while a long read runs, and only then', async () => {
    const inbound = voiceNote();
    await gateway.handle(inbound);
    const turn = await turns.findOneOrFail(user.id, {
      channelMessageId: inbound.channelMessageId,
    });

    // Straight away: nobody has noticed a wait yet.
    await conversations.run({ userId: user.id, turnId: turn.id });
    expect(adapter.typed).toHaveLength(0);

    // Four seconds in, the chat should be showing something.
    vi.setSystemTime(new Date(Date.now() + 4000));
    await conversations.run({ userId: user.id, turnId: turn.id });
    expect(adapter.typed).toEqual([chat]);

    // And not again on the very next look.
    await conversations.run({ userId: user.id, turnId: turn.id });
    expect(adapter.typed).toHaveLength(1);
    vi.useRealTimers();
  });

  it('waits for the transcript instead of answering an empty message', async () => {
    const inbound = voiceNote();
    await gateway.handle(inbound);
    const turn = await turns.findOneOrFail(user.id, {
      channelMessageId: inbound.channelMessageId,
    });

    expect(await conversations.run({ userId: user.id, turnId: turn.id })).toBe(
      'waiting',
    );
    expect(respond).not.toHaveBeenCalled();
    expect(adapter.sent).toHaveLength(0);
    expect(
      await ingestQueue.getJob(ingestJobId(turn.inboundMessageId)),
    ).toBeDefined();
  });

  it('asks for words when the recording cannot be read, without asking the model', async () => {
    transcribe.mockRejectedValue(
      Object.assign(new Error('unreadable'), { status: 400 }),
    );

    await capture();

    expect(respond).not.toHaveBeenCalled();
    expect(adapter.sent[0].text).toBe(INGEST_COPY.transcriptionFailed);
  });

  it('refuses a recording longer than the ceiling before downloading it', async () => {
    const inbound = voiceNote();
    inbound.media![0].durationSeconds = 4000;

    await capture(inbound);

    expect(transcribe).not.toHaveBeenCalled();
    expect(storage.objects.size).toBe(0);
    expect(adapter.sent[0].text).toBe(INGEST_COPY.tooLong);
  });

  it('stops listening once the energy is spent, and says so', async () => {
    await spendAll();

    await capture();

    expect(transcribe).not.toHaveBeenCalled();
    expect(storage.objects.size).toBe(0);
    expect(adapter.sent[0].text).toBe(INGEST_COPY.energy);
  });

  it('hears the same file once, however many times it is sent', async () => {
    await capture();
    await capture();

    expect(transcribe).toHaveBeenCalledTimes(1);
    expect(storage.objects.size).toBe(1);
    expect(adapter.sent).toHaveLength(2);
    expect(adapter.sent[1].text).toBe(`Balasan ${TRANSCRIPT}`);

    // Heard once, but answered twice: the energy follows the answers.
    expect(await spent()).toBe(2);
  });

  describe('photos', () => {
    beforeEach(() => {
      adapter.bytes = PHOTO;
    });

    it('reads a bill, hands the text to the agent, and keeps it searchable', async () => {
      const turn = await capture(photo());

      expect(read).toHaveBeenCalledTimes(1);
      // Labelled as data on its way to the model (F06 §7).
      expect(respond.mock.calls[0][0].text).toBe(
        `<isi-lampiran nama="image.jpg" jenis="invoice" deskripsi="Tagihan listrik PLN sebesar Rp385.000.">\n${EXTRACTED}\n</isi-lampiran>`,
      );

      const attachment = await source
        .getRepository(Attachment)
        .findOneByOrFail({ userId: user.id });
      expect(attachment).toMatchObject({
        sha256: PHOTO_SHA,
        storageKey: `attachments/${user.id}/${PHOTO_SHA}.jpg`,
        mimeType: 'image/jpeg',
        extractionStatus: 'done',
        extractedText: EXTRACTED,
        description: 'Tagihan listrik PLN sebesar Rp385.000.',
        detectedType: 'invoice',
        sourceCaption: null,
        sourceMessageId: turn.inboundMessageId,
      });

      const memory = await source
        .getRepository(Memory)
        .findOneByOrFail({ userId: user.id });
      expect(memory).toMatchObject({
        content: EXTRACTED,
        kind: 'document_chunk',
        sourceAttachmentId: attachment.id,
        sourceMessageId: turn.inboundMessageId,
      });

      expect(await spent()).toBe(1);
    });

    it('keeps the photo with the item it produced', async () => {
      respond.mockImplementation(async (request) => {
        await items.create(request.user, {
          kind: 'reminder',
          title: 'Bayar listrik Rp385.000',
          dueAt: new Date(Date.now() + 86_400_000).toISOString(),
          sourceMessageId: request.messageId,
        });

        return reply('Oke, aku ingetin tanggal 18.');
      });

      const turn = await capture(photo());

      const item = await source
        .getRepository(Item)
        .findOneByOrFail({ userId: user.id });
      expect(item.sourceMessageId).toBe(turn.inboundMessageId);

      const attachment = await source
        .getRepository(Attachment)
        .findOneByOrFail({ userId: user.id });
      expect(attachment.itemId).toBe(item.id);
    });

    it('stops reading photos once the energy is spent, and says so', async () => {
      await spendAll();

      await capture(photo());

      expect(read).not.toHaveBeenCalled();
      expect(respond).not.toHaveBeenCalled();
      expect(adapter.sent[0].text).toBe(INGEST_COPY.fileEnergy);
    });
  });

  describe('documents', () => {
    beforeEach(() => {
      adapter.bytes = PDF;
      read.mockResolvedValue(
        fileRead(CONTRACT, {
          description: 'Kontrak katering kantor selama dua belas bulan.',
          detectedType: 'contract',
        }),
      );
    });

    it('reads a PDF, previews it to the agent, and keeps the whole of it searchable', async () => {
      const turn = await capture(document());

      const attachment = await source
        .getRepository(Attachment)
        .findOneByOrFail({ userId: user.id });
      expect(attachment).toMatchObject({
        sha256: PDF_SHA,
        storageKey: `attachments/${user.id}/${PDF_SHA}.pdf`,
        filename: 'kontrak-vendor.pdf',
        mimeType: 'application/pdf',
        extractionStatus: 'done',
        extractedText: CONTRACT,
        sourceMessageId: turn.inboundMessageId,
      });

      // The agent sees the opening, not the whole contract.
      const sent = respond.mock.calls[0][0].text;
      expect(sent).toContain(
        '<isi-lampiran nama="kontrak-vendor.pdf" jenis="contract"',
      );
      expect(sent).toContain('dipotong');
      expect(sent.length).toBeLessThan(CONTRACT.length);

      const memories = await source
        .getRepository(Memory)
        .findBy({ userId: user.id });
      expect(memories.length).toBeGreaterThan(1);
      for (const memory of memories) {
        expect(memory.kind).toBe('document_chunk');
        expect(memory.tags).toEqual(['kontrak-vendor.pdf']);
        expect(memory.sourceAttachmentId).toBe(attachment.id);
        expect(memory.content).toContain('kontrak-vendor.pdf · bagian');
      }
    });
  });

  describe('links', () => {
    it('does not create an attachment for a URL sent alone', async () => {
      const turn = await capture(link('https://satsy.id/harga'));
      vi.setSystemTime(new Date(Date.now() + 1500));
      await conversations.run({ userId: user.id, turnId: turn.id });

      expect(follow).not.toHaveBeenCalled();
      expect(respond.mock.calls[0][0].text).toBe('https://satsy.id/harga');
      expect(await source.getRepository(Attachment).countBy({ userId: user.id })).toBe(0);
    });

    it('opens what the user pasted and hands the page to the agent as data', async () => {
      const turn = await capture(link('menarik nih https://satsy.id/harga'));
      vi.setSystemTime(new Date(Date.now() + 1500));
      await conversations.run({ userId: user.id, turnId: turn.id });

      expect(follow).toHaveBeenCalledWith('https://satsy.id/harga');
      expect(respond.mock.calls[0][0].text).toBe(
        'menarik nih https://satsy.id/harga\n\n' +
          '<isi-tautan url="https://satsy.id/harga">\n' +
          'Harga satsy — Gratis buat mulai, Rp29.000 sebulan buat Pro.\n' +
          '</isi-tautan>',
      );

      const attachment = await source
        .getRepository(Attachment)
        .findOneByOrFail({ userId: user.id });
      expect(attachment).toMatchObject({
        channelMediaId: 'https://satsy.id/harga',
        filename: 'satsy.id',
        mimeType: 'text/uri-list',
        storageKey: null,
        extractionStatus: 'done',
      });
    });

    it('answers anyway when the site will not be read', async () => {
      follow.mockResolvedValue(null as never);

      await capture(link('artikel menarik https://blocked.test/artikel'));

      expect(respond.mock.calls[0][0].text).toBe(
        'artikel menarik https://blocked.test/artikel',
      );
      expect(adapter.sent).toHaveLength(1);
    });
  });
});
