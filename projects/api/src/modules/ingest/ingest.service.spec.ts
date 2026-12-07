import type { Attachment, Message } from '../../database/entities/index.js';
import type { AttachmentsRepository } from '../attachments/attachments.repository.js';
import { GATEWAY_COPY } from '../gateway/gateway.copy.js';
import type { IngestQueue } from './ingest-queue.service.js';
import type { ConfigService } from '@nestjs/config';
import { INGEST_COPY, INGEST_COPY_EN } from './ingest.copy.js';
import { INGEST_DEADLINE_MS, IngestService } from './ingest.service.js';

const voice = { id: 'file-1', kind: 'audio', mimeType: 'audio/ogg' };

const message = (over: Partial<Message> = {}): Message =>
  ({
    id: 'message-1',
    userId: 'user-1',
    content: null,
    mediaRefs: [voice],
    ...over,
  }) as Message;

const row = (over: Partial<Attachment> = {}): Attachment =>
  ({
    id: 'attachment-1',
    userId: 'user-1',
    sourceMessageId: 'message-1',
    channelMediaId: 'file-1',
    mimeType: 'audio/ogg',
    extractionStatus: 'done',
    extractionError: null,
    ...over,
  }) as Attachment;

const setup = (rows: Attachment[]) => {
  const enqueue = vi.fn().mockResolvedValue(undefined);
  const attachments = {
    forMessage: vi.fn().mockResolvedValue(rows),
  } as unknown as AttachmentsRepository;
  const service = new IngestService(attachments, {
    enqueue,
  } as unknown as IngestQueue, {
    get: () => ({ webAppUrl: 'https://satsy.test' }),
  } as unknown as ConfigService);

  return { service, enqueue };
};

describe('Ingest readiness', () => {
  const accepted = new Date('2026-09-06T10:00:00Z');

  it('has nothing to wait for when the message is only text', async () => {
    const { service, enqueue } = setup([]);

    expect(
      await service.prepare(
        message({ mediaRefs: null, content: 'halo' }),
        accepted,
      ),
    ).toEqual({ state: 'ready' });
    expect(enqueue).not.toHaveBeenCalled();
  });

  it('does not queue or persist a URL sent without a description', async () => {
    const { service, enqueue } = setup([]);
    const incoming = message({ mediaRefs: null, content: 'https://satsy.id/harga' });
    expect(IngestService.needsIngest(incoming)).toBe(false);
    expect(await service.prepare(incoming, accepted, accepted)).toEqual({ state: 'ready' });
    expect(enqueue).not.toHaveBeenCalled();
  });

  // PO decision 2026-10-24: a question about a new upload is answered, so
  // the file is stored and read like any other.
  it('ingests an upload that comes with a question about its content', async () => {
    const { service, enqueue } = setup([]);
    const incoming = message({
      content: 'tanggal berakhirnya kapan?',
      mediaRefs: [{ id: 'photo-1', kind: 'image' }],
    });

    expect(IngestService.needsIngest(incoming)).toBe(true);
    expect(await service.prepare(incoming, accepted, accepted)).toEqual({ state: 'waiting' });
    expect(enqueue).toHaveBeenCalled();
  });

  it('queues the work and waits when nothing has been read yet', async () => {
    const { service, enqueue } = setup([]);

    expect(await service.prepare(message(), accepted, accepted)).toEqual({
      state: 'waiting',
    });
    expect(enqueue).toHaveBeenCalledWith('user-1', 'message-1');
  });

  it('keeps waiting while the attachment is still pending', async () => {
    const { service } = setup([row({ extractionStatus: 'pending' })]);

    expect(await service.prepare(message(), accepted, accepted)).toEqual({
      state: 'waiting',
    });
  });

  it('answers rather than waiting forever when the transcript never arrives', async () => {
    const { service, enqueue } = setup([row({ extractionStatus: 'pending' })]);
    const late = new Date(accepted.getTime() + INGEST_DEADLINE_MS + 1);

    expect(await service.prepare(message(), accepted, late)).toEqual({
      state: 'failed',
      reply: INGEST_COPY.timedOut,
    });
    expect(enqueue).not.toHaveBeenCalled();
  });

  it('calls an image a photo when image processing times out', async () => {
    const photo = message({ mediaRefs: [{ id: 'file-2', kind: 'image' }] });
    const { service } = setup([
      row({
        channelMediaId: 'file-2',
        mimeType: 'image/jpeg',
        extractionStatus: 'pending',
      }),
    ]);
    const late = new Date(accepted.getTime() + INGEST_DEADLINE_MS + 1);

    expect(await service.prepare(photo, accepted, late)).toEqual({
      state: 'failed',
      reply: INGEST_COPY.imageTimedOut,
    });
  });

  it.each([
    ['image', 'image/jpeg', INGEST_COPY.imageTooLarge],
    ['document', 'application/pdf', INGEST_COPY.documentTooLarge],
  ])('directs an oversized %s to the web upload', async (kind, mimeType, reply) => {
    const incoming = message({ mediaRefs: [{ id: 'file-2', kind: kind as 'image' | 'document' }] });
    const { service } = setup([
      row({
        channelMediaId: 'file-2',
        mimeType,
        extractionStatus: 'skipped',
        extractionError: 'too_large',
      }),
    ]);

    expect(await service.prepare(incoming, accepted)).toEqual({
      state: 'failed',
      reply: `${reply} https://satsy.test/file`,
    });
  });

  it('is ready once the transcript is on the message', async () => {
    const { service } = setup([row()]);

    expect(
      await service.prepare(
        message({ content: 'telpon dokter besok' }),
        accepted,
      ),
    ).toEqual({ state: 'ready' });
  });

  it('asks for words when the recording held none', async () => {
    const { service } = setup([row()]);

    expect(await service.prepare(message(), accepted)).toEqual({
      state: 'failed',
      reply: INGEST_COPY.transcriptionFailed,
    });
  });

  it('explains each refusal in the words that fit it', async () => {
    const cases: [Partial<Attachment>, string][] = [
      [
        { extractionStatus: 'skipped', extractionError: 'too_long' },
        INGEST_COPY.tooLong,
      ],
      [
        { extractionStatus: 'skipped', extractionError: 'too_large' },
        INGEST_COPY.tooLarge,
      ],
      [
        { extractionStatus: 'skipped', extractionError: 'unavailable' },
        INGEST_COPY.unavailable,
      ],
      [
        { extractionStatus: 'failed', extractionError: 'empty' },
        INGEST_COPY.transcriptionFailed,
      ],
    ];

    for (const [state, reply] of cases) {
      const { service } = setup([row(state)]);

      expect(await service.prepare(message(), accepted)).toEqual({
        state: 'failed',
        reply,
      });
    }
  });

  it('queues a photo the same way it queues a voice note', async () => {
    const { service, enqueue } = setup([]);
    const photo = message({ mediaRefs: [{ id: 'file-2', kind: 'image' }] });

    expect(await service.prepare(photo, accepted, accepted)).toEqual({
      state: 'waiting',
    });
    expect(enqueue).toHaveBeenCalledWith('user-1', 'message-1');
  });

  it('says a photo, not a voice note, went unread for want of energy', async () => {
    const { service } = setup([
      row({
        mimeType: 'image/jpeg',
        extractionStatus: 'skipped',
        extractionError: 'energy',
        channelMediaId: 'file-2',
      }),
    ]);
    const photo = message({ mediaRefs: [{ id: 'file-2', kind: 'image' }] });

    expect(await service.prepare(photo, accepted)).toEqual({
      state: 'failed',
      reply: INGEST_COPY.fileEnergy,
      outOfEnergy: true,
    });
  });

  it('marks a voice note refused for want of energy, so the worker can tell it once a day', async () => {
    const { service } = setup([
      row({ extractionStatus: 'skipped', extractionError: 'energy' }),
    ]);

    expect(await service.prepare(message(), accepted)).toEqual({
      state: 'failed',
      reply: INGEST_COPY.energy,
      outOfEnergy: true,
    });
  });

  it('does not mark other refusals as out of energy', async () => {
    const { service } = setup([
      row({ extractionStatus: 'skipped', extractionError: 'too_long' }),
    ]);

    expect(await service.prepare(message(), accepted)).not.toHaveProperty(
      'outOfEnergy',
    );
  });

  it('still asks for text when the attachment is a kind nothing can read yet', async () => {
    const { service, enqueue } = setup([]);
    const video = message({ mediaRefs: [{ id: 'file-2', kind: 'video' }] });

    expect(await service.prepare(video, accepted)).toEqual({
      state: 'failed',
      reply: GATEWAY_COPY.textOnly,
    });
    expect(enqueue).not.toHaveBeenCalled();
  });

  it('lets a caption stand on its own when the file cannot be read', async () => {
    const { service } = setup([]);
    const video = message({
      mediaRefs: [{ id: 'file-2', kind: 'video' }],
      content: 'ini video dari lapangan',
    });

    expect(await service.prepare(video, accepted)).toEqual({ state: 'ready' });
  });

  it('returns deterministic media failures in the user selected language', async () => {
    const { service } = setup([
      row({ extractionStatus: 'skipped', extractionError: 'energy' }),
    ]);

    expect(
      await service.prepare(message(), accepted, accepted, 'en-US'),
    ).toEqual({
      state: 'failed',
      reply: INGEST_COPY_EN.energy,
      outOfEnergy: true,
    });
  });
});
