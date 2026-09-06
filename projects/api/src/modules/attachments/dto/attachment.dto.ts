import type {
  Attachment,
  ExtractionStatus,
} from '../../../database/entities/index.js';
import type { AttachmentGroup } from './query-attachments.dto.js';

export class AttachmentDto {
  id: string;
  /** What it is, in the words the file list groups by. */
  kind: AttachmentGroup;
  filename: string;
  mimeType: string;
  /** Zero for a link, which has no bytes anywhere. */
  sizeBytes: number;
  durationSeconds: number | null;
  extractionStatus: ExtractionStatus;
  /** A `SkipReason` when it was refused, or the provider's complaint. */
  extractionError: string | null;
  /** What satsy read out of it. Long documents are cut for the list. */
  excerpt: string | null;
  /** True when the whole of it did not fit in the excerpt. */
  truncated: boolean;
  /** The address itself, for a link. Null for a file. */
  url: string | null;
  /** False when nothing was ever uploaded — a refused file, or a link. */
  downloadable: boolean;
  itemId: string | null;
  sourceMessageId: string | null;
  createdAt: string;
}

export class AttachmentPageDto {
  attachments: AttachmentDto[];
  total: number;
  limit: number;
  offset: number;
}

export class AttachmentUrlDto {
  /** Short-lived and signed. Not to be stored anywhere. */
  url: string;
  expiresAt: string;
}

/** Enough to read in a list; the whole of it is a download away. */
export const EXCERPT_CHARACTERS = 280;

export function groupOf(attachment: Attachment): AttachmentGroup {
  if (attachment.mimeType.startsWith('audio/')) return 'audio';
  if (attachment.mimeType.startsWith('image/')) return 'image';
  if (attachment.mimeType === 'text/uri-list') return 'link';

  return 'document';
}

export function toAttachmentDto(attachment: Attachment): AttachmentDto {
  const kind = groupOf(attachment);
  const text = attachment.extractedText?.trim() ?? '';

  return {
    id: attachment.id,
    kind,
    filename: attachment.filename,
    mimeType: attachment.mimeType,
    sizeBytes: Number(attachment.sizeBytes ?? 0),
    durationSeconds: attachment.durationSeconds,
    extractionStatus: attachment.extractionStatus,
    extractionError: attachment.extractionError,
    excerpt: text ? text.slice(0, EXCERPT_CHARACTERS) : null,
    truncated: text.length > EXCERPT_CHARACTERS,
    url: kind === 'link' ? attachment.channelMediaId : null,
    downloadable: !!attachment.storageKey,
    itemId: attachment.itemId,
    sourceMessageId: attachment.sourceMessageId,
    createdAt: attachment.createdAt.toISOString(),
  };
}
