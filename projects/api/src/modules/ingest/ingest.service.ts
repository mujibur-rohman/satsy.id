import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Attachment, Message } from '../../database/entities/index.js';
import type { SessionConfig } from '../../config/configuration.js';
import { AttachmentsRepository } from '../attachments/attachments.repository.js';
import { gatewayCopy } from '../gateway/gateway.copy.js';
import { ingestCopy } from './ingest.copy.js';
import { IngestQueue } from './ingest-queue.service.js';
import { findLinks, onlyLink } from './links.js';
import { isIngestible, mediaRefsOf, withoutIngestedBlocks } from './media.js';

/**
 * How long the agent waits for a transcript before answering without one.
 *
 * F02 §12 wants a voice note answered in under ten seconds, and the queue's
 * own retries give up well before this. What this number really guards is the
 * case where nothing is coming back at all: without it the turn would be
 * retried every second forever, and the user would be left in silence — which
 * 02-arsitektur-teknis.md §8 rules out more firmly than a wrong answer.
 */
export const INGEST_DEADLINE_MS = 90_000;

/**
 * Links get far less patience than files, because they are the one kind of
 * ingestion the answer does not depend on: the URL is in the message either
 * way, and a page that has not answered in six seconds is not worth making
 * somebody wait for (F02 §11).
 */
export const LINK_DEADLINE_MS = 6000;

export type IngestOutcome =
  /** Either there was no media, or its text is on the message now. */
  | { state: 'ready' }
  /** Work is queued. Come back and look again. */
  | { state: 'waiting' }
  /**
   * Nothing readable will arrive; say this and move on. `outOfEnergy` marks a
   * file refused because energy is spent, which the worker tells in full only
   * once a day (SAT-1).
   */
  | { state: 'failed'; reply: string; outOfEnergy?: true };

/**
 * The agent worker's view of ingestion: it never downloads or transcribes
 * anything itself, it only asks whether the media on a message has become text
 * yet. The work happens in the ingest process (02-arsitektur-teknis.md §3.2),
 * which is separated precisely because it is slow and I/O bound.
 */
@Injectable()
export class IngestService {
  constructor(
    private readonly attachments: AttachmentsRepository,
    private readonly queue: IngestQueue,
    private readonly config: ConfigService,
  ) {}

  /** True when a message carries something the ingest worker can do anything with. */
  static needsIngest(message: Pick<Message, 'mediaRefs' | 'content'>): boolean {
    if (!mediaRefsOf(message).length && onlyLink(message.content)) return false;
    return (
      mediaRefsOf(message).some(isIngestible) ||
      findLinks(withoutIngestedBlocks(message.content)).length > 0
    );
  }

  async prepare(
    message: Message,
    since: Date,
    now = new Date(),
    locale?: string,
  ): Promise<IngestOutcome> {
    if (!mediaRefsOf(message).length && onlyLink(message.content)) return { state: 'ready' };
    const gateway = gatewayCopy(locale);
    const copy = ingestCopy(locale);
    const media = mediaRefsOf(message);
    const links = findLinks(withoutIngestedBlocks(message.content));

    if (media.length === 0 && links.length === 0) return { state: 'ready' };

    const readable = media.filter(isIngestible);

    if (readable.length === 0 && links.length === 0) {
      // A video. Not F02's job yet, so the honest answer is the one that keeps
      // the capture alive: ask for words.
      return message.content
        ? { state: 'ready' }
        : { state: 'failed', reply: gateway.textOnly };
    }

    const rows = await this.attachments.forMessage(message.userId, message.id);
    const byMediaId = new Map(rows.map((row) => [row.channelMediaId, row]));
    const settled = readable.map((ref) => byMediaId.get(ref.id));
    const waiting = settled.some(
      (row) => !row || row.extractionStatus === 'pending',
    );
    const waitingOnLinks = links.some((url) => {
      const row = byMediaId.get(url);

      return !row || row.extractionStatus === 'pending';
    });
    const elapsed = now.getTime() - since.getTime();

    if (waiting || waitingOnLinks) {
      const patience = waiting ? INGEST_DEADLINE_MS : LINK_DEADLINE_MS;

      if (elapsed <= patience) {
        await this.queue.enqueue(message.userId, message.id);

        return { state: 'waiting' };
      }

      // Out of patience. A file nobody could read has to be reported; a link
      // that would not load does not, because the message still stands
      // without it.
      if (waiting) {
        return {
          state: 'failed',
          reply:
            readable.length > 0
              ? timedOutReply(readable, copy)
              : gateway.textOnly,
        };
      }

      return { state: 'ready' };
    }

    const refused = settled.find((row) => row!.extractionStatus !== 'done');

    if (refused) {
      const reply = replyFor(refused, locale, this.webFilesUrl());

      return refused.extractionStatus === 'skipped' &&
        refused.extractionError === 'energy'
        ? { state: 'failed', reply, outOfEnergy: true }
        : { state: 'failed', reply };
    }

    // Every file was read, so its text is on the message — unless there was
    // nothing in it to read.
    if (message.content) return { state: 'ready' };

    return {
      state: 'failed',
      reply: replyFor(
        {
          ...settled[0]!,
          extractionStatus: 'failed',
        } as Attachment,
        locale,
        this.webFilesUrl(),
      ),
    };
  }

  private webFilesUrl(): string {
    const base = this.config.get<SessionConfig>('session')?.webAppUrl;
    return base ? `${base.replace(/\/$/u, '')}/file` : '';
  }
}

function timedOutReply(
  media: ReturnType<typeof mediaRefsOf>,
  copy: ReturnType<typeof ingestCopy>,
): string {
  if (media.every((ref) => ref.kind === 'audio')) return copy.timedOut;
  if (media.every((ref) => ref.kind === 'image')) return copy.imageTimedOut;

  return copy.fileTimedOut;
}

/**
 * The refusal, in the user's language rather than the column's — and in the
 * words that fit what they sent, which the stored MIME type is enough to know.
 */
function replyFor(attachment: Attachment, locale?: string, webFilesUrl = ''): string {
  const image = !!attachment.mimeType?.startsWith('image/');
  const copy = ingestCopy(locale);
  const gateway = gatewayCopy(locale);

  if (attachment.extractionStatus === 'failed') {
    return image ? copy.imageUnreadable
      : attachment.mimeType?.startsWith('audio/') ? copy.transcriptionFailed
        : copy.documentUnreadable;
  }

  switch (attachment.extractionError) {
    case 'too_long':
      return copy.tooLong;
    case 'too_large':
      return [image
        ? copy.imageTooLarge
        : attachment.mimeType?.startsWith('audio/')
          ? copy.tooLarge
          : copy.documentTooLarge,
        attachment.mimeType?.startsWith('audio/') ? '' : webFilesUrl,
      ].filter(Boolean).join(' ');
    case 'energy':
      return attachment.mimeType?.startsWith('audio/')
        ? copy.energy
        : copy.fileEnergy;
    case 'storage_full':
      return copy.storageFull;
    case 'unsupported':
      return image ? copy.imageUnsupported : gateway.textOnly;
    case 'unavailable':
      return image ? copy.imageUnavailable : copy.unavailable;
    default:
      return gateway.textOnly;
  }
}
