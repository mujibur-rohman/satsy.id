import { Injectable, NotFoundException } from '@nestjs/common';
import { API_ERRORS } from '../../common/copy/api-errors.copy.js';
import type { Attachment } from '../../database/entities/index.js';
import { AttachmentsRepository } from './attachments.repository.js';
import type { AttachmentUrlDto } from './dto/attachment.dto.js';
import type {
  AttachmentGroup,
  AttachmentSort,
} from './dto/query-attachments.dto.js';
import { ObjectStorage } from './object-storage.js';

/**
 * Long enough to click and download, short enough that a link copied out of
 * the browser's network tab is worthless by the time it is pasted anywhere.
 */
const DOWNLOAD_TTL_SECONDS = 300;

@Injectable()
export class AttachmentsService {
  constructor(
    private readonly attachments: AttachmentsRepository,
    private readonly storage: ObjectStorage,
  ) {}

  list(
    userId: string,
    query: {
      kind?: AttachmentGroup;
      sort?: AttachmentSort;
      limit: number;
      offset: number;
    },
  ): Promise<[Attachment[], number]> {
    return this.attachments.page(userId, query);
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

  async downloadUrl(userId: string, id: string): Promise<AttachmentUrlDto> {
    const attachment = await this.storedFile(userId, id);
    return {
      url: await this.storage.signedUrl(
        attachment.storageKey!,
        DOWNLOAD_TTL_SECONDS,
      ),
      expiresAt: new Date(
        Date.now() + DOWNLOAD_TTL_SECONDS * 1000,
      ).toISOString(),
    };
  }
}
