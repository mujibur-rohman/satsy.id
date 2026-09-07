import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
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
  'quota',
  // Different from `quota`, and the difference is what the user can do about
  // it: `quota` is a monthly allowance that comes back next month, while this
  // one is F07 §5's 15 GB and only goes away when something is deleted.
  'storage_full',
  'unsupported',
  'unavailable',
] as const;
export type SkipReason = (typeof SKIP_REASONS)[number];

/**
 * 03-model-data.md §attachments. Everything a user sends that is not text.
 *
 * A row is written even when the file is refused — too long, over quota, or a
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
@Index('idx_attachments_vault', ['userId', 'createdAt'], {
  where: 'is_vault AND deleted_at IS NULL',
})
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

  /**
   * F07 §4. A file behind the same door as a vault memory: it stays out of the
   * ordinary file list, its text is kept out of routine retrieval, and every
   * link minted for it is written to `audit_log`.
   *
   * The bytes are not encrypted a second time. They are already at rest under
   * the bucket's own key, the object name carries no filename, and a signed
   * URL is the only way to them — encrypting the blob as well would break the
   * deduplication that makes the same file cost one object instead of two.
   */
  @Column({ type: 'boolean', default: false })
  isVault: boolean;

  @Column({ type: 'uuid', nullable: true })
  sourceMessageId: string | null;

  @ManyToOne(() => Message, { nullable: true })
  @JoinColumn({
    name: 'source_message_id',
    foreignKeyConstraintName: 'fk_attachments_source_message',
  })
  sourceMessage?: Message | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @DeleteDateColumn({ type: 'timestamptz' })
  deletedAt: Date | null;
}
