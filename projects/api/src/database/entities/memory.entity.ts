import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Item } from './item.entity.js';
import { Message } from './message.entity.js';
import { User } from './user.entity.js';

export const MEMORY_KINDS = [
  'fact',
  'preference',
  'document_chunk',
  'event_log',
  'note',
] as const;
export type MemoryKind = (typeof MEMORY_KINDS)[number];

/** The width of the embedding column. Changing it means a migration, not a config change. */
export const EMBEDDING_DIMENSIONS = 1024;

/**
 * 03-model-data.md §memories. Different from `items` in one sentence: items
 * are things to do, memories are things to remember.
 */
/**
 * The one table that opts out of schema sync, and therefore out of
 * `npm run db:check`.
 *
 * Neither of its search indexes can be expressed in entity metadata: pgvector
 * needs `USING hnsw (embedding vector_cosine_ops)` and the full-text index is
 * on an expression, `to_tsvector('indonesian', content)`. Left in, TypeORM
 * would report a drift on every run and want to drop both — turning the drift
 * detector into noise that nobody reads.
 *
 * The cost is real: changes to this table are checked by hand against the
 * migration, not by the tool.
 */
@Entity('memories', { synchronize: false })
export class Memory {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id', foreignKeyConstraintName: 'fk_memories_user' })
  user?: User;

  @Column({ type: 'text' })
  content: string;

  /** The short form that goes into a prompt, when the content is long. */
  @Column({ type: 'text', nullable: true })
  summary: string | null;

  /**
   * pgvector. TypeORM has no native type for it, so it is declared as the raw
   * column type and moved as a string — `[0.1,0.2,...]`, which is pgvector's
   * own text form. The hnsw index lives in the migration.
   */
  @Column({
    type: 'vector' as never,
    length: String(EMBEDDING_DIMENSIONS),
    nullable: true,
  })
  embedding: string | null;

  @Column({ type: 'text' })
  kind: MemoryKind;

  /**
   * F07 §4. A vault memory is the one kind whose content never travels the
   * ordinary path: `content` is left empty, the bytes live in
   * `contentEncrypted`, and there is no embedding — so routine retrieval
   * cannot surface it even if a filter is forgotten somewhere.
   *
   * `summary` stays in the clear on purpose. It is the label the user chose
   * ("Rekening BCA"), and `/brankas` has to list what is in there without
   * opening anything.
   */
  @Column({ type: 'boolean', default: false })
  isVault: boolean;

  /** AES-256-GCM, framed by `vault-cipher.ts`. Null unless `isVault`. */
  @Column({ type: 'bytea', nullable: true })
  contentEncrypted: Buffer | null;

  /** 1..5. Weighs the search ranking, and decides what gets pruned (F06 §5). */
  @Column({ type: 'smallint', default: 3 })
  importance: number;

  @Column({ type: 'text', array: true, default: () => "'{}'" })
  tags: string[];

  @Column({ type: 'uuid', nullable: true })
  sourceItemId: string | null;

  @ManyToOne(() => Item, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({
    name: 'source_item_id',
    foreignKeyConstraintName: 'fk_memories_source_item',
  })
  sourceItem?: Item | null;

  @Column({ type: 'uuid', nullable: true })
  sourceAttachmentId: string | null;

  @Column({ type: 'uuid', nullable: true })
  sourceMessageId: string | null;

  @ManyToOne(() => Message, { nullable: true })
  @JoinColumn({
    name: 'source_message_id',
    foreignKeyConstraintName: 'fk_memories_source_message',
  })
  sourceMessage?: Message | null;

  /** Drives relevance decay: what gets opened often stays near the top. */
  @Column({ type: 'timestamptz', nullable: true })
  lastAccessedAt: Date | null;

  @Column({ type: 'integer', default: 0 })
  accessCount: number;

  /** Set to 30 days out on the free plan (03 §migrasi & retensi). */
  @Column({ type: 'timestamptz', nullable: true })
  expiresAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;

  @DeleteDateColumn({ type: 'timestamptz', nullable: true })
  deletedAt: Date | null;
}
