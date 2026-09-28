import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import type {
  Attachment,
  AttachmentDetectedType,
  ExtractionStatus,
} from '../../../database/entities/index.js';
import type { AttachmentGroup } from './query-attachments.dto.js';

/** Long enough for a real document name, short enough for a list row. */
export const FILENAME_MAX = 200;

const trimmed = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

/** `null` means the top level, and has to survive validation as itself. */
const nullableUuid = ({ value }: { value: unknown }): unknown =>
  value === null || value === '' || value === 'null' ? null : value;

export class AttachmentDto {
  id: string;
  /** What it is, in the words the file list groups by. */
  kind: AttachmentGroup;
  /** Where it is filed. Null for the loose files of older accounts. */
  folderId: string | null;
  /** The share link, when one has been minted. Null means private. */
  shareUrl: string | null;
  sharedAt: string | null;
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
  /** Short AI-generated display summary; never treated as user intent. */
  description: string | null;
  /** Content hint used for labels and relevant follow-up suggestions. */
  detectedType: AttachmentDetectedType | null;
  /** Caption authored by the user before extraction was appended. */
  sourceCaption: string | null;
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

export class UpdateAttachmentDto {
  @IsOptional()
  @Transform(trimmed)
  @IsString()
  @MinLength(1)
  @MaxLength(FILENAME_MAX)
  filename?: string;

  /** Explicit `null` takes the file out of every folder. */
  @IsOptional()
  @Transform(nullableUuid)
  @IsUUID()
  folderId?: string | null;
}

/** One drag can carry a whole selection, so the move endpoint takes a list. */
export class MoveAttachmentsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @IsUUID('4', { each: true })
  ids: string[];

  @Transform(nullableUuid)
  @IsOptional()
  @IsUUID()
  folderId?: string | null;
}

export class UploadAttachmentDto {
  @IsOptional()
  @Transform(nullableUuid)
  @IsUUID()
  folderId?: string | null;
}

export class PresignUploadDto extends UploadAttachmentDto {
  @IsString()
  @MinLength(1)
  @MaxLength(FILENAME_MAX)
  filename: string;

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  mimeType: string;

  @IsInt()
  @Min(1)
  @Max(50 * 1024 * 1024)
  sizeBytes: number;
}

export class CompleteUploadDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2048)
  token: string;
}

export class MultipartUploadDto extends UploadAttachmentDto {
  @IsString()
  @MinLength(1)
  @MaxLength(FILENAME_MAX)
  filename: string;

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  mimeType: string;

  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  sizeBytes: number;
}

export class MultipartSessionDto extends CompleteUploadDto {
  @IsString()
  @MinLength(1)
  uploadId: string;
}

export class MultipartPartDto extends MultipartSessionDto {
  @IsInt()
  @Min(1)
  partNumber: number;
}

export class ShareLinkDto {
  /** The address to hand to somebody else, or null once it is revoked. */
  url: string | null;
  sharedAt: string | null;
}

/** What a person who only has the link is told about the file. */
export class SharedFileDto {
  filename: string;
  kind: AttachmentGroup;
  mimeType: string;
  sizeBytes: number;
  sharedAt: string;
}

/** Enough to read in a list; the whole of it is a download away. */
export const EXCERPT_CHARACTERS = 280;

export function groupOf(attachment: Attachment): AttachmentGroup {
  if (attachment.mimeType.startsWith('audio/')) return 'audio';
  if (attachment.mimeType.startsWith('image/')) return 'image';
  if (attachment.mimeType === 'text/uri-list') return 'link';

  return 'document';
}

/** Where a share link points. `/f/<token>` is a page on the web app, not the API. */
export function shareUrl(baseUrl: string, token: string): string {
  return `${baseUrl.replace(/\/$/, '')}/f/${token}`;
}

export function toAttachmentDto(
  attachment: Attachment,
  shareBaseUrl?: string,
): AttachmentDto {
  const kind = groupOf(attachment);
  const text = attachment.extractedText?.trim() ?? '';

  return {
    id: attachment.id,
    kind,
    folderId: attachment.folderId,
    shareUrl:
      attachment.shareToken && shareBaseUrl
        ? shareUrl(shareBaseUrl, attachment.shareToken)
        : null,
    sharedAt: attachment.sharedAt?.toISOString() ?? null,
    filename: attachment.filename,
    mimeType: attachment.mimeType,
    sizeBytes: Number(attachment.sizeBytes ?? 0),
    durationSeconds: attachment.durationSeconds,
    extractionStatus: attachment.extractionStatus,
    extractionError: attachment.extractionError,
    excerpt: text ? text.slice(0, EXCERPT_CHARACTERS) : null,
    description: attachment.description,
    detectedType: attachment.detectedType,
    sourceCaption: attachment.sourceCaption,
    truncated: text.length > EXCERPT_CHARACTERS,
    url: kind === 'link' ? attachment.channelMediaId : null,
    downloadable: !!attachment.storageKey,
    itemId: attachment.itemId,
    sourceMessageId: attachment.sourceMessageId,
    createdAt: attachment.createdAt.toISOString(),
  };
}
