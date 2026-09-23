import {
  Check,
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Folder } from './folder.entity.js';
import { Item } from './item.entity.js';
import { Message } from './message.entity.js';
import { User } from './user.entity.js';

export const EXTRACTION_STATUSES = [
  'pending',
  'done',
  'failed',
  'skipped',
] as const;
export type ExtractionStatus = (typeof EXTRACTION_STATUSES)[number];

/** A content hint for presentation and follow-up suggestions, never intent. */
export const ATTACHMENT_DETECTED_TYPES = [
  'receipt',
  'invoice',
  'identity_document',
  'contract',
  'report',
  'form',
  'table',
  'screenshot',
  'photo',
  'document',
  'other',
] as const;
export type AttachmentDetectedType = (typeof ATTACHMENT_DETECTED_TYPES)[number];

/**
 * Why a file was refused, in codes rather than sentences.
 *
 * The reply a user reads is chosen from these in `ingest.copy.ts`. Storing the
 * sentence itself would freeze today's wording into every old row, and it
 * would be the wrong language the day a second one is added.
 */
export const SKIP_REASONS = [
  'too_long',
  'too_large',
  // The month's energy is spent. Refused before the download, because a file
  // nobody can be answered about is not worth fetching.
  'energy',
  // Different from `energy`, and the difference is what the user can do about
  // it: energy comes back on the 1st, while this is the plan's storage and
  // only goes away when something is deleted.
  'storage_full',
  'unsupported',
  'unavailable',
] as const;
export type SkipReason = (typeof SKIP_REASONS)[number];

/**
 * 03-model-data.md §attachments. Everything a user sends that is not text.
 *
 * A row is written even when the file is refused — too long, out of energy, or a
 * type nothing can read yet. That is deliberate: "this arrived and satsy did
 * nothing with it" is the only trace of a capture that did not happen, and
 * F02 §12 counts those at zero.
 */
@Entity('attachments')
@Index('uq_attachments_user_sha', ['userId', 'sha256', 'sourceMessageId'], {
  unique: true,
  where: 'sha256 IS NOT NULL AND deleted_at IS NULL',
})
@Index('idx_attachments_message', ['sourceMessageId'], {
  where: 'deleted_at IS NULL',
})
@Check(
  'chk_attachments_detected_type',
  `"detected_type" IS NULL OR "detected_type" IN ('receipt', 'invoice', 'identity_document', 'contract', 'report', 'form', 'table', 'screenshot', 'photo', 'document', 'other')`,
)
export class Attachment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'user_id',
    foreignKeyConstraintName: 'fk_attachments_user',
  })
  user?: User;

  /** Set when the file belongs to something — a receipt to its reminder (F02 §4). */
  @Column({ type: 'uuid', nullable: true })
  itemId: string | null;

  @ManyToOne(() => Item, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({
    name: 'item_id',
    foreignKeyConstraintName: 'fk_attachments_item',
  })
  item?: Item | null;

  /**
   * Which folder it is filed under. Null only for rows written before folders
   * existed and for the brief moment between a refusal and its row — the
   * ingest worker files everything it keeps into one of the system folders.
   */
  @Column({ type: 'uuid', nullable: true })
  folderId: string | null;

  @ManyToOne(() => Folder, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({
    name: 'folder_id',
    foreignKeyConstraintName: 'fk_attachments_folder',
  })
  folder?: Folder | null;

  /**
   * Where the bytes live in the object store, or null when they were never
   * uploaded — a refused file still gets a row, it just has nothing behind it.
   */
  @Column({ type: 'text', nullable: true })
  storageKey: string | null;

  @Column({ type: 'text' })
  filename: string;

  @Column({ type: 'text' })
  mimeType: string;

  /** `bigint` comes back as a string from the driver. */
  @Column({ type: 'bigint', default: 0 })
  sizeBytes: string;

  /**
   * Deduplication (F02 §9): the same file sent twice is uploaded and read
   * once, the second arrival copying the first one's text and object key.
   * Null while nothing has been downloaded, which is why the unique index
   * over it is partial.
   */
  @Column({ type: 'text', nullable: true })
  sha256: string | null;

  /** Audio only. What the speech-to-text bill is measured in. */
  @Column({ type: 'integer', nullable: true })
  durationSeconds: number | null;

  /** The transcript of a voice note, or the OCR of an image. */
  @Column({ type: 'text', nullable: true })
  extractedText: string | null;

  /** Short vision-generated label for file lists and conversational previews. */
  @Column({ type: 'varchar', length: 500, nullable: true })
  description: string | null;

  /** Content classification only. It must never authorize a product action. */
  @Column({ type: 'varchar', length: 32, nullable: true })
  detectedType: AttachmentDetectedType | null;

  /** The user's own caption before OCR blocks were appended to the message. */
  @Column({ type: 'text', nullable: true })
  sourceCaption: string | null;

  @Column({ type: 'text', default: 'pending' })
  extractionStatus: ExtractionStatus;

  /** A `SkipReason` when skipped, the provider's complaint when failed. */
  @Column({ type: 'text', nullable: true })
  extractionError: string | null;

  /**
   * The id the channel gave this file. Opaque here, and the only way a retry
   * can tell which of a message's files it has already handled.
   */
  @Column({ type: 'text', nullable: true })
  channelMediaId: string | null;

  @Column({ type: 'uuid', nullable: true })
  sourceMessageId: string | null;

  @ManyToOne(() => Message, { nullable: true })
  @JoinColumn({
    name: 'source_message_id',
    foreignKeyConstraintName: 'fk_attachments_source_message',
  })
  sourceMessage?: Message | null;

  /**
   * The secret half of a share link, minted on demand and thrown away when the
   * link is revoked. Unguessable rather than merely unlisted: the link is the
   * whole of the permission, so it has to be worth as much as a password and
   * as cheap to change.
   */
  @Column({ type: 'text', nullable: true, unique: true })
  shareToken: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  sharedAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @DeleteDateColumn({ type: 'timestamptz' })
  deletedAt: Date | null;
}
