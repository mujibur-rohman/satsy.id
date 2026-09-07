import { createHash } from 'node:crypto';
import type {
  Attachment,
  Message,
  User,
} from '../../database/entities/index.js';
import type { AttachmentsRepository } from '../attachments/attachments.repository.js';
import type { ObjectStorage } from '../attachments/object-storage.js';
import type { ChannelAdapter } from '../gateway/channel-adapter.js';
import type { ChannelRegistry } from '../gateway/channel-registry.js';
import type { MessagesRepository } from '../messages/messages.repository.js';
import type { UsageService } from '../usage/usage.service.js';
import type { UsersRepository } from '../users/users.repository.js';
import type { MemoriesService } from '../memories/memories.service.js';
import { PRO_STORAGE_BYTES } from '../users/plan.js';
import { detectSensitive } from '../vault/sensitive.js';
import type { VaultService } from '../vault/vault.service.js';
import { IngestWorker } from './ingest.worker.service.js';
import type { LinkPreview, LinkReader } from './link-reader.js';
import type { Transcriber } from './transcriber.js';
import type { FileReader } from './file-reader.js';

const AUDIO = Buffer.from('a voice note');
const SHA = createHash('sha256').update(AUDIO).digest('hex');
const IMAGE = Buffer.from('a photo of an electricity bill');
const IMAGE_SHA = createHash('sha256').update(IMAGE).digest('hex');
const PDF = Buffer.from('%PDF-1.7 a vendor contract');
const PDF_SHA = createHash('sha256').update(PDF).digest('hex');
const LONG = Array.from(
  { length: 40 },
  (_, index) =>
    `Pasal ${index + 1}. Vendor wajib mengirim laporan bulanan paling lambat tanggal sepuluh setiap bulannya. `,
).join('');
const TRANSCRIPT = 'ingetin besok pagi telpon dokter gigi';
const EXTRACTED =
  'Tagihan listrik PLN\nPelanggan 5321 9087 4412\nJumlah Rp385.000\nJatuh tempo 20 September 2026';

/**
 * Pro, because F07 §5 only keeps the bytes for Pro and these tests are about
 * what ingestion does with a file, not about what a plan is worth. The free
 * plan gets its own tests further down.
 */
const user = { id: 'user-1', plan: 'pro', planExpiresAt: null } as User;
const freeUser = { id: 'user-1', plan: 'free', planExpiresAt: null } as User;

const message = (over: Partial<Message> = {}): Message =>
  ({
    id: 'message-1',
    userId: 'user-1',
    channel: 'telegram',
    content: null,
    mediaRefs: [
      {
        id: 'file-1',
        kind: 'audio',
        mimeType: 'audio/ogg',
        sizeBytes: AUDIO.byteLength,
        durationSeconds: 15,
      },
    ],
    ...over,
  }) as Message;

class FakeAttachments {
  rows: Attachment[] = [];

  async forMessage(userId: string, messageId: string): Promise<Attachment[]> {
    return this.rows.filter(
      (row) => row.userId === userId && row.sourceMessageId === messageId,
    );
  }

  async findDuplicate(
    userId: string,
    sha256: string,
    excludeMessageId: string,
  ): Promise<Attachment | null> {
    return (
      this.rows.find(
        (row) =>
          row.userId === userId &&
          row.sha256 === sha256 &&
          row.extractionStatus === 'done' &&
          row.sourceMessageId !== excludeMessageId,
      ) ?? null
    );
  }

  async create(userId: string, data: Partial<Attachment>): Promise<Attachment> {
    const row = {
      id: `attachment-${this.rows.length + 1}`,
      userId,
      ...data,
    } as Attachment;
    this.rows.push(row);

    return row;
  }

  async update(
    _userId: string,
    where: { id: string },
    patch: Partial<Attachment>,
  ): Promise<void> {
    Object.assign(
      this.rows.find((row) => row.id === where.id)!,
      patch,
    );
  }

  async storageUsedBytes(userId: string): Promise<number> {
    const bySha = new Map<string, number>();

    for (const row of this.rows) {
      if (row.userId === userId && row.storageKey && row.sha256) {
        bySha.set(row.sha256, Number(row.sizeBytes ?? 0));
      }
    }

    return [...bySha.values()].reduce((total, size) => total + size, 0);
  }
}

const setup = (
  over: {
    transcribe?: () => Promise<string>;
    read?: () => Promise<string>;
    link?: () => Promise<LinkPreview | null>;
    user?: User;
  } = {},
) => {
  const account = over.user ?? user;
  const attachments = new FakeAttachments();
  const stored = new Map<string, Buffer>();
  const messages = {
    findOne: vi.fn().mockResolvedValue(message()),
    update: vi.fn().mockResolvedValue(undefined),
  };
  const fetchMedia = vi.fn().mockResolvedValue(AUDIO);
  const put = vi.fn(async (key: string, body: Buffer) => {
    stored.set(key, body);
  });
  const consumeSpeech = vi.fn().mockResolvedValue(true);
  const consumeFileRead = vi.fn().mockResolvedValue(true);
  const transcribe = vi.fn(over.transcribe ?? (async () => TRANSCRIPT));
  const read = vi.fn(over.read ?? (async () => EXTRACTED));
  const save = vi.fn().mockResolvedValue(undefined);
  const follow = vi.fn(over.link ?? (async () => null));
  const vaultCreate = vi.fn().mockResolvedValue({ id: 'vault-1' });
  const worker = new IngestWorker(
    messages as unknown as MessagesRepository,
    attachments as unknown as AttachmentsRepository,
    { findById: async () => account } as unknown as UsersRepository,
    { consumeSpeech, consumeFileRead } as unknown as UsageService,
    {
      get: () => ({ fetchMedia }) as unknown as ChannelAdapter,
    } as unknown as ChannelRegistry,
    { isConfigured: true, put } as unknown as ObjectStorage,
    { isConfigured: true, transcribe } as unknown as Transcriber,
    { isConfigured: true, read } as unknown as FileReader,
    { read: follow } as unknown as LinkReader,
    { isConfigured: true, save } as unknown as MemoriesService,
    {
      // The real detector, so a test that sends a NIK exercises the rule the
      // product ships rather than a stub that agrees with it.
      detect: (text: string) => detectSensitive(text),
      create: vaultCreate,
    } as unknown as VaultService,
  );

  return {
    worker,
    attachments,
    messages,
    fetchMedia,
    put,
    stored,
    consumeSpeech,
    consumeFileRead,
    transcribe,
    read,
    follow,
    save,
    vaultCreate,
  };
};

const job = { userId: 'user-1', messageId: 'message-1' };

describe('Voice note ingestion', () => {
  it('stores the audio and puts the transcript on the message', async () => {
    const { worker, attachments, messages, put, stored } = setup();

    await worker.run(job);

    const key = `attachments/user-1/${SHA}.ogg`;
    expect(put).toHaveBeenCalledWith(key, AUDIO, 'audio/ogg');
    expect(stored.get(key)).toBe(AUDIO);
    expect(attachments.rows).toHaveLength(1);
    expect(attachments.rows[0]).toMatchObject({
      sha256: SHA,
      storageKey: key,
      extractionStatus: 'done',
      extractedText: TRANSCRIPT,
      durationSeconds: 15,
      sizeBytes: String(AUDIO.byteLength),
    });
    expect(messages.update).toHaveBeenCalledWith(
      'user-1',
      { id: 'message-1' },
      { content: TRANSCRIPT },
    );
  });

  it('keeps a caption in front of what was said', async () => {
    const { worker, messages } = setup();
    messages.findOne.mockResolvedValue(message({ content: 'lupa nih' }));

    await worker.run(job);

    expect(messages.update).toHaveBeenCalledWith(
      'user-1',
      { id: 'message-1' },
      { content: `lupa nih\n\n${TRANSCRIPT}` },
    );
  });

  it('writes the transcript once even if the job runs twice', async () => {
    const { worker, messages, transcribe } = setup();

    await worker.run(job);
    await worker.run(job);

    expect(transcribe).toHaveBeenCalledTimes(1);
    expect(messages.update).toHaveBeenCalledTimes(1);
  });

  it('reuses a file it has heard before instead of paying to hear it again', async () => {
    const { worker, attachments, put, consumeSpeech, transcribe, messages } =
      setup();
    attachments.rows.push({
      id: 'attachment-0',
      userId: 'user-1',
      sourceMessageId: 'older-message',
      sha256: SHA,
      storageKey: `attachments/user-1/${SHA}.ogg`,
      extractionStatus: 'done',
      extractedText: TRANSCRIPT,
    } as Attachment);

    await worker.run(job);

    expect(put).not.toHaveBeenCalled();
    expect(transcribe).not.toHaveBeenCalled();
    expect(consumeSpeech).not.toHaveBeenCalled();
    expect(messages.update).toHaveBeenCalledWith(
      'user-1',
      { id: 'message-1' },
      { content: TRANSCRIPT },
    );
  });

  it('refuses a recording past the ceiling without downloading it', async () => {
    const { worker, attachments, messages, fetchMedia } = setup();
    messages.findOne.mockResolvedValue(
      message({
        mediaRefs: [{ id: 'file-1', kind: 'audio', durationSeconds: 3600 }],
      }),
    );

    await worker.run(job);

    expect(fetchMedia).not.toHaveBeenCalled();
    expect(attachments.rows[0]).toMatchObject({
      extractionStatus: 'skipped',
      extractionError: 'too_long',
    });
    expect(messages.update).not.toHaveBeenCalled();
  });

  it('records the refusal when the month has run out of minutes', async () => {
    const { worker, attachments, put, consumeSpeech, messages } = setup();
    consumeSpeech.mockResolvedValue(false);

    await worker.run(job);

    expect(consumeSpeech).toHaveBeenCalledWith(user, 15);
    expect(put).not.toHaveBeenCalled();
    expect(attachments.rows[0]).toMatchObject({
      extractionStatus: 'skipped',
      extractionError: 'quota',
    });
    expect(messages.update).not.toHaveBeenCalled();
  });

  it('says nothing was heard when the recording holds no words', async () => {
    const { worker, attachments, messages } = setup({
      transcribe: async () => '',
    });

    await worker.run(job);

    expect(attachments.rows[0]).toMatchObject({
      extractionStatus: 'failed',
      extractionError: 'empty',
    });
    expect(messages.update).not.toHaveBeenCalled();
  });

  it('gives up on a file the provider rejects', async () => {
    const { worker, attachments } = setup({
      transcribe: async () => {
        throw Object.assign(new Error('unsupported format'), { status: 400 });
      },
    });

    await worker.run(job);

    expect(attachments.rows[0].extractionStatus).toBe('failed');
  });

  it('lets the queue retry when the provider is the one having trouble', async () => {
    const { worker, attachments } = setup({
      transcribe: async () => {
        throw Object.assign(new Error('bad gateway'), { status: 502 });
      },
    });

    await expect(worker.run(job)).rejects.toThrow('bad gateway');
    // Still pending, so the retry picks it up rather than skipping it.
    expect(attachments.rows[0].extractionStatus).toBe('pending');
  });

  describe('photos', () => {
    const photo = (mimeType?: string) =>
      message({
        mediaRefs: [
          {
            id: 'file-1',
            kind: 'image',
            sizeBytes: IMAGE.byteLength,
            ...(mimeType && { mimeType }),
          },
        ],
      });

    it('reads a photo, stores it, and keeps what it said in memory', async () => {
      const { worker, attachments, messages, fetchMedia, put, read, save } =
        setup();
      messages.findOne.mockResolvedValue(photo());
      fetchMedia.mockResolvedValue(IMAGE);

      await worker.run(job);

      // Telegram sends a photo with no MIME type at all; JPEG is what it
      // re-encodes every one of them to.
      const key = `attachments/user-1/${IMAGE_SHA}.jpg`;
      expect(read).toHaveBeenCalledWith({
        bytes: IMAGE,
        mimeType: 'image/jpeg',
        fileName: 'image.jpg',
      });
      expect(put).toHaveBeenCalledWith(key, IMAGE, 'image/jpeg');
      expect(attachments.rows[0]).toMatchObject({
        sha256: IMAGE_SHA,
        storageKey: key,
        mimeType: 'image/jpeg',
        extractionStatus: 'done',
        extractedText: EXTRACTED,
      });
      // Wrapped and labelled, so the model reads it as something the user
      // handed over rather than something they said (F06 §7).
      expect(messages.update).toHaveBeenCalledWith(
        'user-1',
        { id: 'message-1' },
        {
          content: `<isi-lampiran nama="image.jpg">\n${EXTRACTED}\n</isi-lampiran>`,
        },
      );
      expect(save).toHaveBeenCalledWith(user, {
        content: EXTRACTED,
        kind: 'document_chunk',
        importance: 3,
        tags: ['image.jpg'],
        sourceMessageId: 'message-1',
        sourceAttachmentId: attachments.rows[0].id,
      });
    });

    it('does not fill the memory with a photo that said almost nothing', async () => {
      const { worker, messages, fetchMedia, save } = setup({
        read: async () => 'Foto kucing.',
      });
      messages.findOne.mockResolvedValue(photo());
      fetchMedia.mockResolvedValue(IMAGE);

      await worker.run(job);

      expect(save).not.toHaveBeenCalled();
      expect(messages.update).toHaveBeenCalled();
    });

    it('never remembers a transcript, which is already the message', async () => {
      const { worker, save } = setup();

      await worker.run(job);

      expect(save).not.toHaveBeenCalled();
    });

    it('refuses a format the model cannot read, without downloading it', async () => {
      const { worker, attachments, messages, fetchMedia } = setup();
      messages.findOne.mockResolvedValue(photo('image/heic'));

      await worker.run(job);

      expect(fetchMedia).not.toHaveBeenCalled();
      expect(attachments.rows[0]).toMatchObject({
        extractionStatus: 'skipped',
        extractionError: 'unsupported',
      });
    });

    it('charges a photo to the picture quota, not the speech one', async () => {
      const {
        worker,
        attachments,
        messages,
        fetchMedia,
        put,
        consumeFileRead,
        consumeSpeech,
      } = setup();
      messages.findOne.mockResolvedValue(photo());
      fetchMedia.mockResolvedValue(IMAGE);
      consumeFileRead.mockResolvedValue(false);

      await worker.run(job);

      expect(consumeSpeech).not.toHaveBeenCalled();
      expect(put).not.toHaveBeenCalled();
      expect(attachments.rows[0]).toMatchObject({
        extractionStatus: 'skipped',
        extractionError: 'quota',
      });
    });
  });

  describe('documents', () => {
    const pdf = (mimeType = 'application/pdf', fileName = 'kontrak.pdf') =>
      message({
        mediaRefs: [
          {
            id: 'file-1',
            kind: 'document',
            mimeType,
            fileName,
            sizeBytes: PDF.byteLength,
          },
        ],
      });

    it('reads a PDF and keeps it in searchable pieces', async () => {
      const { worker, attachments, messages, fetchMedia, put, read, save } =
        setup({ read: async () => LONG });
      messages.findOne.mockResolvedValue(pdf());
      fetchMedia.mockResolvedValue(PDF);

      await worker.run(job);

      expect(read).toHaveBeenCalledWith({
        bytes: PDF,
        mimeType: 'application/pdf',
        fileName: 'kontrak.pdf',
      });
      expect(put).toHaveBeenCalledWith(
        `attachments/user-1/${PDF_SHA}.pdf`,
        PDF,
        'application/pdf',
      );
      expect(attachments.rows[0]).toMatchObject({
        filename: 'kontrak.pdf',
        extractionStatus: 'done',
        extractedText: LONG,
      });

      // The whole contract is in the memories; only its opening goes in front
      // of the model with the message.
      const [, , patch] = messages.update.mock.calls[0];
      expect(patch.content).toContain('<isi-lampiran nama="kontrak.pdf">');
      expect(patch.content).toContain('dipotong');
      expect(patch.content.length).toBeLessThan(LONG.length);

      expect(save.mock.calls.length).toBeGreaterThan(1);
      for (const [, request] of save.mock.calls) {
        expect(request.kind).toBe('document_chunk');
        expect(request.tags).toEqual(['kontrak.pdf']);
        // Every chunk says where it came from, so an answer can cite it.
        expect(request.content).toMatch(/^\[kontrak\.pdf · bagian \d+\/\d+\]/u);
      }
    });

    it('keeps a short document whole in the message', async () => {
      const { worker, messages, fetchMedia } = setup({
        read: async () => 'Invoice INV-2026-0871, jatuh tempo 20 September.',
      });
      messages.findOne.mockResolvedValue(pdf());
      fetchMedia.mockResolvedValue(PDF);

      await worker.run(job);

      const [, , patch] = messages.update.mock.calls[0];
      expect(patch.content).toBe(
        '<isi-lampiran nama="kontrak.pdf">\nInvoice INV-2026-0871, jatuh tempo 20 September.\n</isi-lampiran>',
      );
    });

    it('stores a format it cannot read without pretending to have read it', async () => {
      const { worker, attachments, messages, fetchMedia } = setup();
      messages.findOne.mockResolvedValue(
        pdf(
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'proposal.docx',
        ),
      );

      await worker.run(job);

      expect(fetchMedia).not.toHaveBeenCalled();
      expect(attachments.rows[0]).toMatchObject({
        filename: 'proposal.docx',
        extractionStatus: 'skipped',
        extractionError: 'unsupported',
      });
    });

    it('charges a document to the file quota, like a photo', async () => {
      const { worker, messages, fetchMedia, consumeFileRead, consumeSpeech } =
        setup();
      messages.findOne.mockResolvedValue(pdf());
      fetchMedia.mockResolvedValue(PDF);

      await worker.run(job);

      expect(consumeFileRead).toHaveBeenCalledTimes(1);
      expect(consumeSpeech).not.toHaveBeenCalled();
    });
  });

  describe('links', () => {
    const link = (content: string) => message({ mediaRefs: null, content });

    it('opens a link and keeps what the page says about itself', async () => {
      const { worker, attachments, messages, follow } = setup({
        link: async () => ({
          url: 'https://satsy.id/harga',
          title: 'Harga satsy',
          description: 'Gratis buat mulai, Rp29.000 sebulan buat Pro.',
        }),
      });
      messages.findOne.mockResolvedValue(
        link('menarik nih https://satsy.id/harga'),
      );

      await worker.run(job);

      expect(follow).toHaveBeenCalledWith('https://satsy.id/harga');
      expect(attachments.rows[0]).toMatchObject({
        channelMediaId: 'https://satsy.id/harga',
        filename: 'satsy.id',
        mimeType: 'text/uri-list',
        extractionStatus: 'done',
      });
      expect(messages.update).toHaveBeenCalledWith(
        'user-1',
        { id: 'message-1' },
        {
          content:
            'menarik nih https://satsy.id/harga\n\n' +
            '<isi-tautan url="https://satsy.id/harga">\n' +
            'Harga satsy — Gratis buat mulai, Rp29.000 sebulan buat Pro.\n' +
            '</isi-tautan>',
        },
      );
    });

    it('leaves the message alone when the site will not be read', async () => {
      const { worker, attachments, messages } = setup({
        link: async () => null,
      });
      messages.findOne.mockResolvedValue(link('https://blocked.test/x'));

      await worker.run(job);

      expect(attachments.rows[0]).toMatchObject({
        extractionStatus: 'skipped',
        extractionError: 'unavailable',
      });
      expect(messages.update).not.toHaveBeenCalled();
    });

    it('does not follow the links a page mentions, only the ones a person sent', async () => {
      const { worker, follow, messages } = setup({
        link: async () => ({ url: 'https://satsy.id', title: 'satsy' }),
      });
      messages.findOne.mockResolvedValue(
        link(
          'https://satsy.id\n\n<isi-tautan url="https://satsy.id">\nLihat juga https://elsewhere.test/x\n</isi-tautan>',
        ),
      );

      await worker.run(job);

      // Normalised by the URL parser, which is also what makes the row's id
      // stable across two spellings of the same address.
      expect(follow).toHaveBeenCalledExactlyOnceWith('https://satsy.id/');
    });

    it('costs no quota — nothing is downloaded and no model is called', async () => {
      const { worker, consumeFileRead, consumeSpeech, put, messages } = setup({
        link: async () => ({ url: 'https://satsy.id', title: 'satsy' }),
      });
      messages.findOne.mockResolvedValue(link('https://satsy.id'));

      await worker.run(job);

      expect(consumeFileRead).not.toHaveBeenCalled();
      expect(consumeSpeech).not.toHaveBeenCalled();
      expect(put).not.toHaveBeenCalled();
    });
  });
});

/**
 * F07 §5 — what is kept, and for whom. The reading of the file is unchanged on
 * every plan; the retention of its bytes is what the plan buys.
 */
describe('attachment storage (F07 §5)', () => {
  const photo = () =>
    message({
      mediaRefs: [
        { id: 'file-1', kind: 'image', sizeBytes: IMAGE.byteLength },
      ],
    });

  it('reads a free user\'s photo but keeps no object for it', async () => {
    const { worker, attachments, messages, fetchMedia, put, save } = setup({
      user: freeUser,
    });
    messages.findOne.mockResolvedValue(photo());
    fetchMedia.mockResolvedValue(IMAGE);

    await worker.run(job);

    expect(put).not.toHaveBeenCalled();
    expect(attachments.rows[0]).toMatchObject({
      storageKey: null,
      extractionStatus: 'done',
      extractedText: EXTRACTED,
    });
    // The point of the trade: nothing to download later, but the bill is still
    // remembered and still searchable.
    expect(save).toHaveBeenCalled();
    expect(messages.update).toHaveBeenCalled();
  });

  it('refuses a Pro upload that would go over the limit, before charging for it', async () => {
    const { worker, attachments, messages, fetchMedia, put, consumeFileRead } =
      setup();
    messages.findOne.mockResolvedValue(photo());
    fetchMedia.mockResolvedValue(IMAGE);
    vi.spyOn(attachments, 'storageUsedBytes').mockResolvedValue(
      PRO_STORAGE_BYTES,
    );

    await worker.run(job);

    expect(attachments.rows[0]).toMatchObject({
      extractionStatus: 'skipped',
      extractionError: 'storage_full',
    });
    expect(put).not.toHaveBeenCalled();
    // A refused file must not also cost the monthly allowance for reading one.
    expect(consumeFileRead).not.toHaveBeenCalled();
  });
});

/**
 * F07 §4, the scenario the spec spells out: a photo carrying a NIK locks
 * itself, tells the user, and is not left anywhere the routine paths look.
 */
describe('a file that locks itself (F07 §4)', () => {
  const ktp = () =>
    message({
      mediaRefs: [
        { id: 'file-1', kind: 'image', sizeBytes: IMAGE.byteLength },
      ],
    });
  const KTP_TEXT =
    'REPUBLIK INDONESIA\nNIK: 3175 0620 0890 0001\nNama: RINA PUSPITA';

  const readKtp = () => setup({ read: async () => KTP_TEXT });

  it('marks the attachment', async () => {
    const { worker, attachments, messages, fetchMedia } = readKtp();
    messages.findOne.mockResolvedValue(ktp());
    fetchMedia.mockResolvedValue(IMAGE);

    await worker.run(job);

    expect(attachments.rows[0].isVault).toBe(true);
  });

  it('encrypts what it said instead of putting it in searchable memory', async () => {
    const { worker, messages, fetchMedia, save, vaultCreate } = readKtp();
    messages.findOne.mockResolvedValue(ktp());
    fetchMedia.mockResolvedValue(IMAGE);

    await worker.run(job);

    expect(save).not.toHaveBeenCalled();
    expect(vaultCreate).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ content: KTP_TEXT }),
    );
  });

  it('stays locked when the same file arrives again', async () => {
    const { worker, attachments, messages, fetchMedia } = readKtp();
    attachments.rows.push({
      id: 'attachment-0',
      userId: 'user-1',
      sourceMessageId: 'message-0',
      sha256: IMAGE_SHA,
      storageKey: `attachments/user-1/${IMAGE_SHA}.jpg`,
      extractedText: KTP_TEXT,
      extractionStatus: 'done',
      isVault: true,
    } as unknown as Attachment);
    messages.findOne.mockResolvedValue(ktp());
    fetchMedia.mockResolvedValue(IMAGE);

    await worker.run(job);

    // The dedup branch skips the reading, which is where detection normally
    // runs — so the flag has to be carried rather than re-derived by luck.
    expect(attachments.rows.at(-1)!.isVault).toBe(true);
    expect(messages.update.mock.calls[0][2].content).not.toContain('3175');
  });

  /**
   * The one that would be easiest to get wrong. The text is written onto the
   * message, and the message is the history every later turn carries — so
   * pasting a NIK there would send it to the model on every turn afterwards,
   * which is the opposite of what F07 §4 promises.
   */
  it('never writes the content onto the message', async () => {
    const { worker, messages, fetchMedia } = readKtp();
    messages.findOne.mockResolvedValue(ktp());
    fetchMedia.mockResolvedValue(IMAGE);

    await worker.run(job);

    const [, , patch] = messages.update.mock.calls[0];

    expect(patch.content).not.toContain('3175');
    expect(patch.content).toContain('brankas');
  });
});
