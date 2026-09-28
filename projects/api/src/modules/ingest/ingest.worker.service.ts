import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { createHash } from 'node:crypto';
import type { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity.js';
import type {
  Attachment,
  Message,
  SkipReason,
  User,
} from '../../database/entities/index.js';
import { AttachmentsRepository } from '../attachments/attachments.repository.js';
import { ObjectStorage, attachmentKey } from '../attachments/object-storage.js';
import { FoldersService } from '../attachments/folders.service.js';
import type { MediaRef } from '../gateway/channel-adapter.js';
import { ChannelRegistry } from '../gateway/channel-registry.js';
import { MemoriesService } from '../memories/memories.service.js';
import { MessagesRepository } from '../messages/messages.repository.js';
import { EnergyService } from '../energy/energy.service.js';
import { planTier, storageLimitBytes } from '../users/plan.js';
import { UsersRepository } from '../users/users.repository.js';
import type { IngestJob } from './ingest-job.js';
import {
  DOCUMENT_PREVIEW_CHARACTERS,
  MAX_AUDIO_SECONDS,
  asFileBlock,
  asLinkBlock,
  describeMedia,
  isIngestible,
  isSupportedDocument,
  isSupportedImage,
  mediaRefsOf,
  withoutIngestedBlocks,
} from './media.js';
import { chunk } from './chunks.js';
import { FileReader, type FileReadResult } from './file-reader.js';
import { LinkReader } from './link-reader.js';
import { findLinks, onlyLink } from './links.js';
import { isAttachmentContentRequest } from './attachment-content-request.js';
import { Transcriber } from './transcriber.js';
import { contentImageFilename } from './image-filename.js';

/** Told to the provider rather than detected — see `Transcriber`. */
const SPOKEN_LANGUAGE = 'id';

/**
 * Below this a photo said nothing worth remembering — a sign, a face, a
 * screenshot of two words. Embedding those would fill the memory with noise
 * that outranks nothing and costs on every save (F06 §5).
 */
const MEMORABLE_CHARACTERS = 40;

/**
 * The Ingest Worker of 02-arsitektur-teknis.md §3.2.
 *
 * Download, hash, store, read — where reading is speech-to-text for a voice
 * note and a vision call for a photo. The result is written onto the message
 * itself, which is what makes the rest of the system able to ignore that the
 * turn ever had media in it: the agent, the history it reads and the search
 * over it all work on `messages.content`.
 *
 * Every refusal is recorded as an attachment row rather than thrown away.
 * F02 §12 counts captures that became nothing at zero, and a row is how that
 * number can be counted at all.
 */
@Injectable()
export class IngestWorker {
  private readonly logger = new Logger(IngestWorker.name);

  constructor(
    private readonly messages: MessagesRepository,
    private readonly attachments: AttachmentsRepository,
    private readonly users: UsersRepository,
    private readonly energy: EnergyService,
    private readonly channels: ChannelRegistry,
    private readonly storage: ObjectStorage,
    private readonly transcriber: Transcriber,
    private readonly files: FileReader,
    private readonly links: LinkReader,
    private readonly memories: MemoriesService,
    private readonly folders: FoldersService,
    private readonly source: DataSource,
  ) {}

  async run(job: IngestJob): Promise<void> {
    const message = await this.messages.findOne(job.userId, {
      id: job.messageId,
    });

    if (!message) return;

    // A queued job may predate the gateway check. Never download or persist
    // the rejected upload, even if an old queue entry is retried.
    if (isAttachmentContentRequest(message)) return;

    // A URL without context waits for the user's description before any row
    // is created. This also protects jobs queued before the gateway changed.
    if (!mediaRefsOf(message).length && onlyLink(message.content)) return;

    const media = mediaRefsOf(message).filter(isIngestible);
    const links = findLinks(withoutIngestedBlocks(message.content));

    if (media.length === 0 && links.length === 0) return;

    const user = await this.users.findById(job.userId);

    if (!user) return;

    const before = await this.attachments.forMessage(job.userId, message.id);
    const outstandingMedia = media.filter((ref) => !isSettled(before, ref.id));
    const outstandingLinks = links.filter((url) => !isSettled(before, url));

    // Nothing left to do means the text was already written onto the message,
    // and writing it again would append it twice.
    if (outstandingMedia.length === 0 && outstandingLinks.length === 0) return;

    for (const ref of outstandingMedia) {
      await this.ingest(
        user,
        message,
        ref,
        before.find((row) => row.channelMediaId === ref.id),
      );
    }

    for (const url of outstandingLinks) {
      await this.follow(
        message,
        url,
        before.find((row) => row.channelMediaId === url),
      );
    }

    const after = await this.attachments.forMessage(job.userId, message.id);
    const rowFor = (id: string) =>
      after.find(
        (row) =>
          row.channelMediaId === id &&
          row.extractionStatus === 'done' &&
          !!row.extractedText?.trim(),
      );
    const read = media
      .map((ref) => rowFor(ref.id))
      .filter((row): row is Attachment => !!row);
    const followed = links
      .map((url) => rowFor(url))
      .filter((row): row is Attachment => !!row);

    if (read.length === 0 && followed.length === 0) return;

    // A caption keeps its place in front of what was heard, seen or opened.
    await this.messages.update(
      job.userId,
      { id: message.id },
      {
        content: [
          message.content,
          ...read.map((row) => inContext(row, media.find((ref) => ref.id === row.channelMediaId))),
          ...followed.map((row) =>
            asLinkBlock(row.channelMediaId!, row.extractedText!.trim()),
          ),
        ]
          .filter(Boolean)
          .join('\n\n'),
      },
    );

    for (const row of read) await this.remember(user, message, row);
  }

  /**
   * Opens a link the user pasted and keeps what the page says about itself.
   *
   * Never a failure the user hears about: F02 §11 wants a site that blocks
   * bots to cost nothing, and the URL is in their message either way. The row
   * is still written, so the next look knows not to try again.
   */
  private async follow(
    message: Message,
    url: string,
    existing: Attachment | undefined,
  ): Promise<void> {
    const preview = await this.links.read(url).catch(() => null);
    const text = preview
      ? [preview.title, preview.description].filter(Boolean).join(' — ')
      : '';

    await this.save(message.userId, existing, {
      folderId: await this.folders.systemFolderId(message.userId, 'link'),
      channelMediaId: url,
      sourceMessageId: message.id,
      filename: hostOf(url),
      // A link is not a file, but it settles, refuses and deduplicates like
      // one, and giving it a second table would be a second set of all three.
      mimeType: 'text/uri-list',
      sizeBytes: '0',
      ...(text
        ? { extractedText: text, extractionStatus: 'done' as const }
        : {
            extractionStatus: 'skipped' as const,
            extractionError: 'unavailable' as const,
          }),
    });
  }

  private async ingest(
    user: User,
    message: Message,
    ref: MediaRef,
    existing: Attachment | undefined,
  ): Promise<void> {
    const { mimeType, extension, maxBytes } = describeMedia(ref);
    const originalFilename = ref.fileName ?? `${ref.kind}${extension}`;
    const imageFilename = (suggestedFilename?: string | null) =>
      ref.kind === 'image'
        ? contentImageFilename(originalFilename, suggestedFilename)
        : originalFilename;
    // Every arrival lands in the folder for its kind. A file with no place is
    // a file nobody finds again, and the four system folders exist precisely
    // so this decision never has to be made per message.
    const folderId = await this.folders.systemFolderId(
      user.id,
      // `isIngestible` never lets video through, but the folder has to be a
      // real one for whatever does arrive — "not audio and not a picture" is
      // a document, the same rule the list has always grouped by.
      ref.kind === 'audio' || ref.kind === 'image' ? ref.kind : 'document',
    );
    const record = (patch: QueryDeepPartialEntity<Attachment>) =>
      this.save(user.id, existing, {
        folderId,
        channelMediaId: ref.id,
        sourceMessageId: message.id,
        filename: originalFilename,
        mimeType,
        sizeBytes: String(ref.sizeBytes ?? 0),
        durationSeconds: ref.durationSeconds ?? null,
        sourceCaption: withoutIngestedBlocks(message.content).trim() || null,
        ...patch,
      });
    const refuse = (extractionError: SkipReason) =>
      record({ extractionStatus: 'skipped', extractionError });

    // Channel metadata can reject oversized uploads before any download,
    // regardless of the reader or the account's remaining energy.
    if ((ref.sizeBytes ?? 0) > maxBytes) {
      await refuse('too_large');

      return;
    }

    const reader = ref.kind === 'audio' ? this.transcriber : this.files;

    if (!this.storage.isConfigured || !reader.isConfigured) {
      await refuse('unavailable');

      return;
    }

    // Reading a file is AI work, and the turn that answers it is what pays
    // the one energy. With nothing left there will be no answer, so the file
    // is refused before the bytes leave the channel — nothing is spent here,
    // and the refusal is the reply. A duplicate is refused too: it would cost
    // no reading, but it could still not be answered.
    let energyUser: User | null = user;
    if (user.accountKind === 'group') {
      const [group] = await this.source.query<{ owner_user_id: string }[]>(
        `SELECT owner_user_id FROM groups WHERE workspace_user_id = $1 AND status = 'active'`,
        [user.id],
      );
      energyUser = group ? await this.users.findById(group.owner_user_id) : null;
    }
    if (!energyUser ||
        (user.accountKind === 'group' && planTier(energyUser) !== 'max') ||
        !(await this.energy.hasEnergy(energyUser))) {
      await refuse('energy');

      return;
    }

    // Every cap that can be checked before the download is checked before the
    // download: refusing a file costs nothing if the bytes never move.
    if (ref.kind === 'image' && !isSupportedImage(mimeType)) {
      await refuse('unsupported');

      return;
    }

    if (ref.kind === 'document' && !isSupportedDocument(mimeType)) {
      await refuse('unsupported');

      return;
    }

    if (
      ref.kind === 'audio' &&
      (ref.durationSeconds ?? 0) > MAX_AUDIO_SECONDS
    ) {
      await refuse('too_long');

      return;
    }

    const adapter = this.channels.get(message.channel);

    if (!adapter) {
      // A deployment that cannot reach the channel it was handed work for.
      // Throwing retries the job, which is right: the fix is a restart, not a
      // message telling the user their voice note was bad.
      throw new Error(`No adapter registered for ${message.channel}`);
    }

    const bytes = await adapter.fetchMedia(ref);

    if (bytes.byteLength > maxBytes) {
      await refuse('too_large');

      return;
    }

    const sha256 = createHash('sha256').update(bytes).digest('hex');
    const duplicate = await this.attachments.findDuplicate(
      user.id,
      sha256,
      message.id,
    );

    // F02 §9: the same file is neither uploaded nor read a second time.
    if (
      duplicate?.extractedText &&
      (ref.kind === 'audio' || duplicate.detectedType)
    ) {
      await record({
        filename: imageFilename(duplicate.filename),
        sha256,
        storageKey: duplicate.storageKey,
        sizeBytes: String(bytes.byteLength),
        extractedText: duplicate.extractedText,
        description: duplicate.description,
        detectedType: duplicate.detectedType,
        extractionStatus: 'done',
      });

      return;
    }

    // Attachments created before structured classification have OCR text but
    // no detected type. Reuse their stored object, but read the bytes once to
    // repair the metadata instead of cloning the incomplete legacy row forever.
    if (duplicate?.extractedText && ref.kind !== 'audio') {
      try {
        const fileName = ref.fileName ?? `${ref.kind}${extension}`;
        const result = await this.files.read({ bytes, mimeType, fileName });
        const text = result.extractedText.trim();

        await record({
          filename: imageFilename(result.suggestedFilename),
          sha256,
          storageKey: duplicate.storageKey,
          sizeBytes: String(bytes.byteLength),
          extractedText: text || duplicate.extractedText,
          description: result.description ?? duplicate.description,
          detectedType: result.detectedType,
          extractionStatus: 'done',
        });

        return;
      } catch (error) {
        if (!isPermanent(error)) throw error;

        this.logger.warn(
          `Could not refresh attachment metadata from ${duplicate.id}: ${String(error)}`,
        );
        await record({
          filename: imageFilename(duplicate.filename),
          sha256,
          storageKey: duplicate.storageKey,
          sizeBytes: String(bytes.byteLength),
          extractedText: duplicate.extractedText,
          description: duplicate.description,
          detectedType: duplicate.detectedType,
          extractionStatus: 'done',
        });

        return;
      }
    }

    // F07 §5: every plan keeps what it reads, so a file with no room is a
    // file that is not read either.
    const retain = await this.canRetain(user, bytes.byteLength);

    if (retain === 'full') {
      await refuse('storage_full');

      return;
    }

    const key = attachmentKey(user.id, sha256, extension);

    await this.storage.put(key, bytes, mimeType);

    const row = await record({
      sha256,
      storageKey: key,
      sizeBytes: String(bytes.byteLength),
      extractionStatus: 'pending',
    });

    try {
      const fileName = ref.fileName ?? `${ref.kind}${extension}`;
      const result: FileReadResult =
        ref.kind === 'audio'
          ? {
              extractedText: await this.transcriber.transcribe({
                audio: bytes,
                fileName: `${sha256}${extension}`,
                mimeType,
                language: SPOKEN_LANGUAGE,
              }),
              description: null,
              detectedType: 'other',
            }
          : await this.files.read({ bytes, mimeType, fileName });
      const text = result.extractedText.trim();

      await this.attachments.update(
        user.id,
        { id: row.id },
        text
          ? {
              filename: imageFilename(result.suggestedFilename),
              extractedText: text,
              description: result.description,
              detectedType: ref.kind === 'audio' ? null : result.detectedType,
              extractionStatus: 'done',
            }
          : // Silence, or a photo of nothing. F02 §11 is explicit that this
            // asks to be typed rather than guessed at.
            { extractionStatus: 'failed', extractionError: 'empty' },
      );
    } catch (error) {
      if (!isPermanent(error)) throw error;

      this.logger.warn(`Could not read attachment ${row.id}: ${String(error)}`);
      await this.attachments.update(
        user.id,
        { id: row.id },
        {
          extractionStatus: 'failed',
          extractionError: String(error).slice(0, 500),
        },
      );
    }
  }

  /**
   * Whether there is room for this file's bytes.
   *
   * `full` is an account that has used its 50 MB (Free), 15 GB (Pro) or
   * 35 GB (Max) — a refusal the user can act on by deleting something, which
   * is why F07 names the largest files rather than only stating the number.
   */
  private async canRetain(user: User, bytes: number): Promise<'yes' | 'full'> {
    const limit = storageLimitBytes(user);
    const used = await this.attachments.storageUsedBytes(user.id);

    return used + bytes > limit ? 'full' : 'yes';
  }

  /**
   * F02 §4 and F06 §6: what a file said stays searchable after the
   * conversation has moved on — the receipt whose amount nobody wrote down,
   * the contract clause nobody will find again.
   *
   * A transcript is not saved here. The user's own words are already the
   * message, and the agent decides what of them is worth remembering through
   * `save_memory`; doing both would store every sentence twice.
   *
   * Failing to remember must not fail the capture, so this swallows.
   */
  private async remember(
    user: User,
    message: Message,
    attachment: Attachment,
  ): Promise<void> {
    const text = attachment.extractedText?.trim() ?? '';

    if (
      attachment.mimeType.startsWith('audio/') ||
      !this.memories.isConfigured
    ) {
      return;
    }

    // One memory for a photo, a chunk per idea for a document (F06 §6). The
    // source is written into the chunk itself, because an answer about a
    // document has to be able to say which file it came from.
    const fileName = attachment.filename;
    const pieces = chunk(text);
    const parts = pieces.map((piece, index) =>
      pieces.length > 1
        ? `[${fileName} · bagian ${index + 1}/${pieces.length}]\n${piece}`
        : piece,
    );

    for (const content of parts) {
      if (content.length < MEMORABLE_CHARACTERS) continue;

      try {
        await this.memories.save(user, {
          content,
          kind: 'document_chunk',
          importance: 3,
          tags: [fileName],
          sourceMessageId: message.id,
          sourceAttachmentId: attachment.id,
        });
      } catch (error) {
        this.logger.warn(
          `Could not remember attachment ${attachment.id}: ${String(error)}`,
        );

        return;
      }
    }
  }

  private async save(
    userId: string,
    existing: Attachment | undefined,
    data: QueryDeepPartialEntity<Attachment>,
  ): Promise<Attachment> {
    if (existing) {
      await this.attachments.update(userId, { id: existing.id }, data);

      return { ...existing, ...data } as Attachment;
    }

    return this.attachments.create(
      userId,
      data as Parameters<AttachmentsRepository['create']>[1],
    );
  }
}

/**
 * What goes into the message the agent reads.
 *
 * A transcript is the user talking, so it stands as their own words. A file is
 * something they handed over, so it is wrapped and labelled as data — and a
 * long document is previewed rather than pasted, because the whole of it is in
 * the memories now and pasting it would push everything else out of the
 * context window on every turn afterwards.
 */
function inContext(attachment: Attachment, ref?: MediaRef): string {
  const text = attachment.extractedText!.trim();

  // Voice notes are spoken commands. A named audio upload is a file whose
  // transcription is data, even if its words sound like a command.
  if (attachment.mimeType.startsWith('audio/') &&
      (!ref?.fileName || /^voice(?:[._-]|$)/iu.test(ref.fileName))) return text;

  const detectedType = attachment.mimeType.startsWith('audio/')
    ? 'audio'
    : attachment.detectedType;

  if (text.length <= DOCUMENT_PREVIEW_CHARACTERS) {
    return asFileBlock(attachment.filename, text, {
      description: attachment.description,
      detectedType,
    });
  }

  return asFileBlock(
    attachment.filename,
    `${text.slice(0, DOCUMENT_PREVIEW_CHARACTERS).trimEnd()}\n\n(dipotong — sisanya sudah aku simpan dan bisa dicari)`,
    {
      description: attachment.description,
      detectedType,
    },
  );
}

function isSettled(rows: Attachment[], mediaId: string): boolean {
  const row = rows.find((candidate) => candidate.channelMediaId === mediaId);

  return !!row && row.extractionStatus !== 'pending';
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

/**
 * Whether asking again could possibly help.
 *
 * A rejected file is rejected forever, so the user is told now. A 5xx, a rate
 * limit or a dropped connection is the queue's problem, and it has three
 * attempts to solve it before anybody is bothered.
 */
function isPermanent(error: unknown): boolean {
  const status = (error as { status?: number }).status;

  return (
    typeof status === 'number' &&
    status >= 400 &&
    status < 500 &&
    status !== 429
  );
}
