import type { FoldersService } from '../attachments/folders.service.js';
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
import type { EnergyService } from '../energy/energy.service.js';
import type { UsersRepository } from '../users/users.repository.js';
import type { MemoriesService } from '../memories/memories.service.js';
import { PLAN_LIMITS } from '../users/plan.js';
import { IngestWorker } from './ingest.worker.service.js';
import type { LinkPreview, LinkReader } from './link-reader.js';
import type { Transcriber } from './transcriber.js';
import type { FileReader, FileReadResult } from './file-reader.js';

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
const fileRead = (
  extractedText: string,
  over: Partial<FileReadResult> = {},
): FileReadResult => ({
  extractedText,
  description: 'Tagihan listrik dengan total Rp385.000.',
  detectedType: 'invoice',
  ...over,
});

/**
 * Pro, because these tests are about what ingestion does with a file, not
 * about what a plan is worth. The free plan gets its own tests further down.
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
    read?: () => Promise<FileReadResult>;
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
  const hasEnergy = vi.fn().mockResolvedValue(true);
  const groupQuery = vi.fn().mockResolvedValue([{ owner_user_id: 'owner-1' }]);
  const transcribe = vi.fn(over.transcribe ?? (async () => TRANSCRIPT));
  const read = vi.fn(over.read ?? (async () => fileRead(EXTRACTED)));
  const save = vi.fn().mockResolvedValue(undefined);
  const follow = vi.fn(over.link ?? (async () => null));
  const worker = new IngestWorker(
    messages as unknown as MessagesRepository,
    attachments as unknown as AttachmentsRepository,
    { findById: async (id: string) => id === 'owner-1' ? { ...user, id, plan: 'max' } : account } as unknown as UsersRepository,
    { hasEnergy } as unknown as EnergyService,
    {
      get: () => ({ fetchMedia }) as unknown as ChannelAdapter,
    } as unknown as ChannelRegistry,
    { isConfigured: true, put } as unknown as ObjectStorage,
    { isConfigured: true, transcribe } as unknown as Transcriber,
    { isConfigured: true, read } as unknown as FileReader,
    { read: follow } as unknown as LinkReader,
    { isConfigured: true, save } as unknown as MemoriesService,
    { systemFolderId: async () => 'folder-1' } as unknown as FoldersService,
    { query: groupQuery } as never,
  );

  return {
    worker,
    attachments,
    messages,
    fetchMedia,
    put,
    stored,
    hasEnergy,
    groupQuery,
    transcribe,
    read,
    follow,
    save,
  };
};

const job = { userId: 'user-1', messageId: 'message-1' };

describe('rejected content requests', () => {
  it('does not fetch, store, read, or index the attachment even if queued', async () => {
    const { worker, attachments, messages, fetchMedia, put, read, save } = setup();
    messages.findOne.mockResolvedValue(message({
      content: 'ini isinya apa?',
      mediaRefs: [{ id: 'photo-1', kind: 'image', mimeType: 'image/jpeg' }],
    }));

    await worker.run(job);

    expect(attachments.rows).toHaveLength(0);
    expect(fetchMedia).not.toHaveBeenCalled();
    expect(put).not.toHaveBeenCalled();
    expect(read).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
    expect(messages.update).not.toHaveBeenCalled();
  });
});

describe('oversized chat uploads', () => {
  it('rejects a photo over 10 MB before downloading or storing it', async () => {
    const { worker, attachments, messages, fetchMedia, put, read } = setup();
    messages.findOne.mockResolvedValue(message({
      mediaRefs: [{
        id: 'photo-1',
        kind: 'image',
        mimeType: 'image/jpeg',
        sizeBytes: 10 * 1024 * 1024 + 1,
      }],
    }));

    await worker.run(job);

    expect(attachments.rows).toMatchObject([{ extractionStatus: 'skipped', extractionError: 'too_large' }]);
    expect(fetchMedia).not.toHaveBeenCalled();
    expect(put).not.toHaveBeenCalled();
    expect(read).not.toHaveBeenCalled();
  });
});

describe('Voice note ingestion', () => {
  it('stores a named audio file and labels its transcript as attachment data', async () => {
    const { worker, attachments, messages } = setup();
    messages.findOne.mockResolvedValue(message({ mediaRefs: [{
      id: 'mp3-1', kind: 'audio', fileName: 'Gang Masjid 48.mp3',
      mimeType: 'audio/mpeg', sizeBytes: AUDIO.byteLength, durationSeconds: 138,
    }] }));

    await worker.run(job);

    expect(attachments.rows[0]).toMatchObject({
      filename: 'Gang Masjid 48.mp3', mimeType: 'audio/mpeg',
    });
    expect(messages.update).toHaveBeenCalledWith('user-1', { id: 'message-1' }, {
      content: `<isi-lampiran nama="Gang Masjid 48.mp3" jenis="audio">\n${TRANSCRIPT}\n</isi-lampiran>`,
    });
  });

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
    const { worker, attachments, put, transcribe, messages } = setup();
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

  it('refuses a voice note without downloading it when energy is spent', async () => {
    const {
      worker,
      attachments,
      put,
      fetchMedia,
      hasEnergy,
      transcribe,
      messages,
    } = setup();
    hasEnergy.mockResolvedValue(false);

    await worker.run(job);

    expect(hasEnergy).toHaveBeenCalledWith(user);
    expect(fetchMedia).not.toHaveBeenCalled();
    expect(put).not.toHaveBeenCalled();
    expect(transcribe).not.toHaveBeenCalled();
    expect(attachments.rows[0]).toMatchObject({
      extractionStatus: 'skipped',
      extractionError: 'energy',
    });
    expect(messages.update).not.toHaveBeenCalled();
  });

  it('checks the Max owner energy before reading group media', async () => {
    const { worker, groupQuery, hasEnergy } = setup({
      user: { ...user, accountKind: 'group' },
    });

    await worker.run(job);

    expect(groupQuery).toHaveBeenCalledWith(
      expect.stringContaining('workspace_user_id = $1'),
      [user.id],
    );
    expect(hasEnergy).toHaveBeenCalledWith(expect.objectContaining({ id: 'owner-1' }));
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

    it('saves a generic photo with the content-based filename from the reader', async () => {
      const { worker, attachments, messages, fetchMedia } = setup({
        read: async () => fileRead('HUMAN BODY PARTS', {
          description: 'Poster edukatif tentang bagian tubuh manusia.',
          suggestedFilename: 'poster-edukatif-bagian-tubuh',
          detectedType: 'photo',
        }),
      });
      messages.findOne.mockResolvedValue(photo());
      fetchMedia.mockResolvedValue(IMAGE);

      await worker.run(job);

      expect(attachments.rows[0].filename).toBe('poster-edukatif-bagian-tubuh.jpg');
      expect(messages.update.mock.calls[0][2].content).toContain(
        '<isi-lampiran nama="poster-edukatif-bagian-tubuh.jpg"',
      );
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
        description: 'Tagihan listrik dengan total Rp385.000.',
        detectedType: 'invoice',
        sourceCaption: null,
      });
      // Wrapped and labelled, so the model reads it as something the user
      // handed over rather than something they said (F06 §7).
      expect(messages.update).toHaveBeenCalledWith(
        'user-1',
        { id: 'message-1' },
        {
          content: `<isi-lampiran nama="image.jpg" jenis="invoice" deskripsi="Tagihan listrik dengan total Rp385.000.">\n${EXTRACTED}\n</isi-lampiran>`,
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

    it('refreshes missing structured metadata when a legacy duplicate is uploaded', async () => {
      const { worker, attachments, messages, fetchMedia, put, read } = setup();
      messages.findOne.mockResolvedValue(photo());
      fetchMedia.mockResolvedValue(IMAGE);
      attachments.rows.push({
        id: 'attachment-legacy',
        userId: 'user-1',
        sourceMessageId: 'older-message',
        sha256: IMAGE_SHA,
        storageKey: `attachments/user-1/${IMAGE_SHA}.jpg`,
        sizeBytes: String(IMAGE.byteLength),
        mimeType: 'image/jpeg',
        extractionStatus: 'done',
        extractedText: EXTRACTED,
        description: EXTRACTED.replaceAll('\n', ' '),
        detectedType: null,
      } as Attachment);

      await worker.run(job);

      expect(put).not.toHaveBeenCalled();
      expect(read).toHaveBeenCalledOnce();
      expect(attachments.rows.at(-1)).toMatchObject({
        storageKey: `attachments/user-1/${IMAGE_SHA}.jpg`,
        description: 'Tagihan listrik dengan total Rp385.000.',
        detectedType: 'invoice',
      });
      expect(messages.update).toHaveBeenCalledWith(
        'user-1',
        { id: 'message-1' },
        {
          content: `<isi-lampiran nama="image.jpg" jenis="invoice" deskripsi="Tagihan listrik dengan total Rp385.000.">\n${EXTRACTED}\n</isi-lampiran>`,
        },
      );
    });

    it('does not fill the memory with a photo that said almost nothing', async () => {
      const { worker, messages, fetchMedia, save } = setup({
        read: async () =>
          fileRead('Foto kucing.', {
            description: 'Seekor kucing.',
            detectedType: 'photo',
          }),
      });
      messages.findOne.mockResolvedValue(photo());
      fetchMedia.mockResolvedValue(IMAGE);

      await worker.run(job);

      expect(save).not.toHaveBeenCalled();
      expect(messages.update).toHaveBeenCalled();
    });

    it('stores the user caption separately from derived OCR metadata', async () => {
      const { worker, attachments, messages, fetchMedia } = setup();
      messages.findOne.mockResolvedValue({
        ...photo(),
        content: 'catat ini sebagai pengeluaran',
      });
      fetchMedia.mockResolvedValue(IMAGE);

      await worker.run(job);

      expect(attachments.rows[0]).toMatchObject({
        sourceCaption: 'catat ini sebagai pengeluaran',
        description: 'Tagihan listrik dengan total Rp385.000.',
        detectedType: 'invoice',
      });
      const [, , patch] = messages.update.mock.calls[0];
      expect(patch.content).toMatch(
        /^catat ini sebagai pengeluaran\n\n<isi-lampiran/u,
      );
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

    it('refuses a photo the same way when energy is spent', async () => {
      const {
        worker,
        attachments,
        messages,
        fetchMedia,
        put,
        hasEnergy,
        read,
      } = setup();
      messages.findOne.mockResolvedValue(photo());
      fetchMedia.mockResolvedValue(IMAGE);
      hasEnergy.mockResolvedValue(false);

      await worker.run(job);

      expect(fetchMedia).not.toHaveBeenCalled();
      expect(read).not.toHaveBeenCalled();
      expect(put).not.toHaveBeenCalled();
      expect(attachments.rows[0]).toMatchObject({
        extractionStatus: 'skipped',
        extractionError: 'energy',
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
        setup({
          read: async () => fileRead(LONG, { detectedType: 'contract' }),
        });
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
        extractedText: LONG.trim(),
      });

      // The whole contract is in the memories; only its opening goes in front
      // of the model with the message.
      const [, , patch] = messages.update.mock.calls[0];
      expect(patch.content).toContain(
        '<isi-lampiran nama="kontrak.pdf" jenis="contract"',
      );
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
        read: async () =>
          fileRead('Invoice INV-2026-0871, jatuh tempo 20 September.', {
            description: 'Invoice INV-2026-0871.',
            detectedType: 'invoice',
          }),
      });
      messages.findOne.mockResolvedValue(pdf());
      fetchMedia.mockResolvedValue(PDF);

      await worker.run(job);

      const [, , patch] = messages.update.mock.calls[0];
      expect(patch.content).toBe(
        '<isi-lampiran nama="kontrak.pdf" jenis="invoice" deskripsi="Invoice INV-2026-0871.">\nInvoice INV-2026-0871, jatuh tempo 20 September.\n</isi-lampiran>',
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

    it('only checks energy for a document — the reply is what spends it', async () => {
      const { worker, messages, fetchMedia, hasEnergy } = setup();
      messages.findOne.mockResolvedValue(pdf());
      fetchMedia.mockResolvedValue(PDF);

      await worker.run(job);

      expect(hasEnergy).toHaveBeenCalledTimes(1);
    });
  });

  describe('links', () => {
    const link = (content: string) => message({ mediaRefs: null, content });

    it('does not create a link row before a bare URL gets a description', async () => {
      const { worker, attachments, messages, follow } = setup();
      messages.findOne.mockResolvedValue(link('https://satsy.id/harga'));
      await worker.run(job);
      expect(follow).not.toHaveBeenCalled();
      expect(attachments.rows).toHaveLength(0);
    });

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
      messages.findOne.mockResolvedValue(link('artikel menarik https://blocked.test/x'));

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

    it('needs no energy — nothing is downloaded and no model is called', async () => {
      const { worker, hasEnergy, put, messages } = setup({
        link: async () => ({ url: 'https://satsy.id', title: 'satsy' }),
      });
      messages.findOne.mockResolvedValue(link('https://satsy.id'));

      await worker.run(job);

      expect(hasEnergy).not.toHaveBeenCalled();
      expect(put).not.toHaveBeenCalled();
    });
  });
});

/**
 * F07 §"Penyimpanan" — every plan keeps files, and differs only in how much
 * room it has for them: 50 MB on Free, 15 GB on Pro, 35 GB on Max.
 */
describe('attachment storage (F07)', () => {
  const photo = () =>
    message({
      mediaRefs: [{ id: 'file-1', kind: 'image', sizeBytes: IMAGE.byteLength }],
    });

  it("reads and keeps a free user's photo", async () => {
    const { worker, attachments, messages, fetchMedia, put, read } = setup({
      user: freeUser,
    });
    messages.findOne.mockResolvedValue(photo());
    fetchMedia.mockResolvedValue(IMAGE);

    await worker.run(job);

    expect(read).toHaveBeenCalledTimes(1);
    expect(put).toHaveBeenCalledTimes(1);
    expect(attachments.rows[0]).toMatchObject({
      extractionStatus: 'done',
      extractedText: EXTRACTED,
    });
  });

  it("hears a free user's voice note too", async () => {
    const { worker, attachments, messages, transcribe } = setup({
      user: freeUser,
    });
    messages.findOne.mockResolvedValue(message({}));

    await worker.run(job);

    expect(transcribe).toHaveBeenCalledTimes(1);
    expect(attachments.rows[0]).toMatchObject({ extractionStatus: 'done' });
  });

  it('refuses a free upload past 50 MB before reading it', async () => {
    const { worker, attachments, messages, fetchMedia, put, read } = setup({
      user: freeUser,
    });
    messages.findOne.mockResolvedValue(photo());
    fetchMedia.mockResolvedValue(IMAGE);
    vi.spyOn(attachments, 'storageUsedBytes').mockResolvedValue(
      PLAN_LIMITS.free.storageBytes,
    );

    await worker.run(job);

    expect(attachments.rows[0]).toMatchObject({
      extractionStatus: 'skipped',
      extractionError: 'storage_full',
    });
    expect(put).not.toHaveBeenCalled();
    expect(read).not.toHaveBeenCalled();
  });

  it('gives Pro room a free account does not have', async () => {
    const { worker, attachments, messages, fetchMedia, put } = setup();
    messages.findOne.mockResolvedValue(photo());
    fetchMedia.mockResolvedValue(IMAGE);
    vi.spyOn(attachments, 'storageUsedBytes').mockResolvedValue(
      PLAN_LIMITS.free.storageBytes,
    );

    await worker.run(job);

    expect(put).toHaveBeenCalledTimes(1);
    expect(attachments.rows[0]).toMatchObject({ extractionStatus: 'done' });
  });

  it('refuses a Pro upload that would go over the limit', async () => {
    const { worker, attachments, messages, fetchMedia, put } = setup();
    messages.findOne.mockResolvedValue(photo());
    fetchMedia.mockResolvedValue(IMAGE);
    vi.spyOn(attachments, 'storageUsedBytes').mockResolvedValue(
      PLAN_LIMITS.pro.storageBytes,
    );

    await worker.run(job);

    expect(attachments.rows[0]).toMatchObject({
      extractionStatus: 'skipped',
      extractionError: 'storage_full',
    });
    expect(put).not.toHaveBeenCalled();
  });
});
