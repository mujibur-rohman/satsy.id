import { createHash, randomBytes } from 'node:crypto';
import { extname } from 'node:path';
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { API_ERRORS } from '../../common/copy/api-errors.copy.js';
import type { SessionConfig } from '../../config/configuration.js';
import type { Attachment, User } from '../../database/entities/index.js';
import { storageLimitBytes } from '../users/plan.js';
import { AttachmentsRepository } from './attachments.repository.js';
import {
  groupOf,
  shareUrl,
  type AttachmentUrlDto,
  type ShareLinkDto,
  type SharedFileDto,
} from './dto/attachment.dto.js';
import type {
  AttachmentGroup,
  AttachmentSort,
} from './dto/query-attachments.dto.js';
import { FoldersService } from './folders.service.js';
import { ObjectStorage, attachmentKey } from './object-storage.js';

/**
 * Long enough to click and download, short enough that a link copied out of
 * the browser's network tab is worthless by the time it is pasted anywhere.
 */
const DOWNLOAD_TTL_SECONDS = 300;

/** What one upload from the dashboard may weigh. */
export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

/** How many rows the trash shows before it asks to be emptied instead. */
const TRASH_PAGE = 200;

@Injectable()
export class AttachmentsService {
  private readonly logger = new Logger(AttachmentsService.name);

  constructor(
    private readonly attachments: AttachmentsRepository,
    private readonly folders: FoldersService,
    private readonly storage: ObjectStorage,
    private readonly config: ConfigService,
  ) {}

  /** The base a share link is built on: a page of the web app, not the API. */
  get shareBaseUrl(): string {
    return this.config.get<SessionConfig>('session')?.webAppUrl ?? '';
  }

  list(
    userId: string,
    query: {
      kind?: AttachmentGroup;
      folderId?: string | 'root';
      search?: string;
      sort?: AttachmentSort;
      limit: number;
      offset: number;
    },
  ): Promise<[Attachment[], number]> {
    return this.attachments.page(userId, query);
  }

  trashed(userId: string): Promise<Attachment[]> {
    return this.attachments.trashed(userId, TRASH_PAGE);
  }

  /**
   * The signature is minted per request rather than stored, so revoking access
   * is a matter of not issuing another one — and a file that was refused
   * before it was ever uploaded is a 404, not a broken link.
   */
  async storedFile(userId: string, id: string): Promise<Attachment> {
    const attachment = await this.attachments.findOneOrFail(userId, { id });

    if (!attachment.storageKey || !this.storage.isConfigured) {
      throw new NotFoundException(API_ERRORS.notFound('Berkas'));
    }

    return attachment;
  }

  async fileMedia(userId: string, id: string) {
    const attachment = await this.storedFile(userId, id);
    return {
      kind: 'document' as const,
      data: await this.storage.get(attachment.storageKey!),
      fileName: attachment.filename,
      mimeType: attachment.mimeType,
    };
  }

  async downloadUrl(
    userId: string,
    id: string,
    forceDownload = false,
  ): Promise<AttachmentUrlDto> {
    const attachment = await this.storedFile(userId, id);

    return this.signedFor(attachment, forceDownload);
  }

  /** Rename a file, move it to another folder, or both. */
  async update(
    userId: string,
    id: string,
    patch: { filename?: string; folderId?: string | null },
  ): Promise<Attachment> {
    const attachment = await this.attachments.findOneOrFail(userId, { id });

    if (patch.folderId) {
      await this.folders.findOneOrFail(userId, patch.folderId);
    }

    const next = {
      ...(patch.filename !== undefined && { filename: patch.filename }),
      ...(patch.folderId !== undefined && { folderId: patch.folderId }),
    };

    if (Object.keys(next).length > 0) {
      await this.attachments.update(userId, { id }, next);
    }

    return { ...attachment, ...next };
  }

  /** One drag can carry several files; this is that drop. */
  async move(
    userId: string,
    ids: string[],
    folderId: string | null,
  ): Promise<number> {
    if (folderId) {
      await this.folders.findOneOrFail(userId, folderId);
    }

    return this.attachments.moveMany(userId, ids, folderId);
  }

  /**
   * Into the trash. The bytes stay where they are and keep counting against
   * the storage allowance — that is what makes the restore below possible, and F07 §5's
   * number stays honest because emptying the trash is what frees the space.
   */
  async trash(userId: string, id: string): Promise<void> {
    await this.attachments.softDelete(userId, { id });
  }

  async restore(userId: string, id: string): Promise<void> {
    const attachment = await this.attachments.findIncludingTrashed(userId, id);

    if (!attachment?.deletedAt) return;

    // A file whose folder is also in the trash would come back invisible, so
    // it comes back to the folder its kind belongs to instead.
    if (attachment.folderId) {
      const folder = await this.folders
        .findOneOrFail(userId, attachment.folderId)
        .catch(() => null);

      if (!folder) {
        await this.attachments.update(
          userId,
          { id },
          {
            folderId: await this.folders.systemFolderId(
              userId,
              groupOf(attachment),
            ),
          },
        );
      }
    }

    await this.attachments.restore(userId, { id });
  }

  /**
   * Gone for good, bytes included.
   *
   * The object is only removed when no other row still points at it:
   * deduplication (F02 §9) means one upload can back several files, and
   * deleting the bytes out from under the others would turn one deletion into
   * several broken downloads.
   */
  async purge(userId: string, id: string): Promise<void> {
    const attachment = await this.attachments.findIncludingTrashed(userId, id);

    if (!attachment) {
      throw new NotFoundException(API_ERRORS.notFound('Berkas'));
    }

    const shared =
      attachment.sha256 !== null &&
      (await this.attachments.sharesStorage(userId, attachment.sha256, id));

    await this.attachments.hardDelete(userId, id);

    if (attachment.storageKey && !shared && this.storage.isConfigured) {
      try {
        await this.storage.remove(attachment.storageKey);
      } catch (error) {
        // The row is already gone; a stranded object is a cost, not a bug the
        // user can act on, and the retention sweep will pass over it again.
        this.logger.warn(
          `Could not remove object ${attachment.storageKey}: ${String(error)}`,
        );
      }
    }
  }

  /** Mints a share link, or returns the one that already exists. */
  async share(userId: string, id: string): Promise<ShareLinkDto> {
    const attachment = await this.attachments.findOneOrFail(userId, { id });

    if (!attachment.storageKey) {
      throw new BadRequestException(
        groupOf(attachment) === 'link'
          ? API_ERRORS.linkHasNoFile
          : API_ERRORS.notFound('Berkas'),
      );
    }

    if (attachment.shareToken) {
      return {
        url: shareUrl(this.shareBaseUrl, attachment.shareToken),
        sharedAt: attachment.sharedAt?.toISOString() ?? null,
      };
    }

    const token = randomBytes(24).toString('base64url');
    const sharedAt = new Date();

    await this.attachments.update(
      userId,
      { id },
      { shareToken: token, sharedAt },
    );

    return {
      url: shareUrl(this.shareBaseUrl, token),
      sharedAt: sharedAt.toISOString(),
    };
  }

  /** Revoking is forgetting the token: every copy of the link dies with it. */
  async unshare(userId: string, id: string): Promise<ShareLinkDto> {
    await this.attachments.findOneOrFail(userId, { id });
    await this.attachments.update(
      userId,
      { id },
      { shareToken: null, sharedAt: null },
    );

    return { url: null, sharedAt: null };
  }

  /** What somebody holding only the link is allowed to know. */
  async sharedFile(token: string): Promise<SharedFileDto> {
    const attachment = await this.sharedOrFail(token);

    return {
      filename: attachment.filename,
      kind: groupOf(attachment),
      mimeType: attachment.mimeType,
      sizeBytes: Number(attachment.sizeBytes ?? 0),
      sharedAt: (attachment.sharedAt ?? attachment.createdAt).toISOString(),
    };
  }

  async sharedDownloadUrl(token: string): Promise<AttachmentUrlDto> {
    return this.signedFor(await this.sharedOrFail(token));
  }

  /**
   * An upload from the dashboard.
   *
   * It is stored, not read, so it costs storage and no energy: charging for a
   * file the user filed by hand rather than asked a question about would be a
   * bill for something nobody requested.
   * What satsy heard and read still comes from chat.
   */
  async upload(
    user: User,
    file: { originalname: string; mimetype: string; buffer: Buffer },
    folderId: string | null,
  ): Promise<Attachment> {
    if (!this.storage.isConfigured) {
      throw new NotFoundException(API_ERRORS.notFound('Penyimpanan'));
    }

    const bytes = file.buffer;

    if (!bytes?.byteLength) {
      throw new BadRequestException(API_ERRORS.uploadEmpty);
    }

    if (bytes.byteLength > MAX_UPLOAD_BYTES) {
      throw new BadRequestException(
        API_ERRORS.uploadTooLarge(`${MAX_UPLOAD_BYTES / 1024 / 1024} MB`),
      );
    }

    const used = await this.attachments.storageUsedBytes(user.id);

    if (used + bytes.byteLength > storageLimitBytes(user)) {
      throw new BadRequestException(API_ERRORS.storageFull);
    }

    const filename = safeName(file.originalname);
    const mimeType = file.mimetype || 'application/octet-stream';
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    const key = attachmentKey(user.id, sha256, extname(filename).slice(0, 10));

    await this.storage.put(key, bytes, mimeType);

    const destination =
      folderId ??
      (await this.folders.systemFolderId(
        user.id,
        groupOf({ mimeType } as Attachment),
      ));

    if (folderId) {
      await this.folders.findOneOrFail(user.id, folderId);
    }

    return this.attachments.create(user.id, {
      folderId: destination,
      storageKey: key,
      filename,
      mimeType,
      sizeBytes: String(bytes.byteLength),
      sha256,
      // Stored, never read — and that is not a refusal, so it carries no
      // reason for one.
      extractionStatus: 'skipped',
      extractionError: null,
    });
  }

  /** Store a file produced by a server-side tool in the immutable Tools folder. */
  async storeGenerated(
    user: User,
    file: { filename: string; mimeType: string; bytes: Buffer },
  ): Promise<Attachment> {
    if (!this.storage.isConfigured) {
      throw new NotFoundException(API_ERRORS.notFound('Penyimpanan'));
    }

    const used = await this.attachments.storageUsedBytes(user.id);
    const sha256 = createHash('sha256').update(file.bytes).digest('hex');
    const duplicate = await this.attachments.findDuplicateByHash(user.id, sha256);
    const extraBytes = duplicate?.storageKey ? 0 : file.bytes.byteLength;

    if (used + extraBytes > storageLimitBytes(user)) {
      throw new BadRequestException(API_ERRORS.storageFull);
    }

    const filename = safeName(file.filename);
    const key = duplicate?.storageKey ?? attachmentKey(
      user.id,
      sha256,
      extname(filename).slice(0, 10),
    );

    if (!duplicate?.storageKey) {
      await this.storage.put(key, file.bytes, file.mimeType);
    }

    return this.attachments.create(user.id, {
      folderId: await this.folders.systemFolderId(user.id, 'tools'),
      storageKey: key,
      filename,
      mimeType: file.mimeType,
      sizeBytes: String(file.bytes.byteLength),
      sha256,
      extractionStatus: 'skipped',
      extractionError: null,
    });
  }

  private async sharedOrFail(token: string): Promise<Attachment> {
    const attachment = await this.attachments.findByShareToken(token);

    if (!attachment?.storageKey || !this.storage.isConfigured) {
      throw new NotFoundException(API_ERRORS.shareLinkInvalid);
    }

    return attachment;
  }

  private async signedFor(
    attachment: Attachment,
    forceDownload = false,
  ): Promise<AttachmentUrlDto> {
    const url = forceDownload
      ? await this.storage.signedUrl(
          attachment.storageKey!,
          DOWNLOAD_TTL_SECONDS,
          attachment.filename,
        )
      : await this.storage.signedUrl(
          attachment.storageKey!,
          DOWNLOAD_TTL_SECONDS,
        );

    return {
      url,
      expiresAt: new Date(
        Date.now() + DOWNLOAD_TTL_SECONDS * 1000,
      ).toISOString(),
    };
  }
}

/**
 * A filename is displayed, not resolved — but it also ends up in a
 * `Content-Disposition` header, so the separators and control characters go.
 */
function safeName(name: string): string {
  const cleaned = (name || 'berkas')
    .replace(/[/\\]/g, '-')
    // oxlint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f"]/g, '')
    .trim();

  return cleaned.slice(0, 200) || 'berkas';
}
