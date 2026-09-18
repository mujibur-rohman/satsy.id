import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { User } from './user.entity.js';

/**
 * The four folders every account has, named after what a person calls the
 * thing rather than after a MIME type.
 *
 * They exist because satsy has to put a file somewhere the moment it arrives,
 * and "somewhere" cannot be a decision made per message. A folder that is
 * always there is also the one place the agent can be told about.
 */
export const SYSTEM_FOLDERS = [
  'audio',
  'image',
  'document',
  'link',
  'finance',
  'tools',
] as const;
export type SystemFolder = (typeof SYSTEM_FOLDERS)[number];

/** The Indonesian names the four are seeded with; the dashboard localizes them. */
export const SYSTEM_FOLDER_NAMES: Record<SystemFolder, string> = {
  audio: 'Suara',
  image: 'Foto',
  document: 'Dokumen',
  link: 'Tautan',
  finance: 'Finance',
  tools: 'Tools',
};

/** Deep enough for any real filing, shallow enough that a move cannot loop far. */
export const MAX_FOLDER_DEPTH = 10;

/**
 * A folder in the file manager (F10 §5).
 *
 * Folders are rows rather than a computed grouping over `mime_type`, which is
 * the difference between a filter and a place: a filter cannot hold a photo of
 * a contract under "Dokumen", and filing is exactly the thing people want to
 * do to a file after satsy has read it.
 */
@Entity('folders')
@Index('uq_folders_user_system', ['userId', 'systemKind'], {
  unique: true,
  where: 'system_kind IS NOT NULL AND deleted_at IS NULL',
})
@Index('idx_folders_parent', ['userId', 'parentId'], {
  where: 'deleted_at IS NULL',
})
export class Folder {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'user_id',
    foreignKeyConstraintName: 'fk_folders_user',
  })
  user?: User;

  /** Null for a top-level folder, which is where the four system ones live. */
  @Column({ type: 'uuid', nullable: true })
  parentId: string | null;

  @ManyToOne(() => Folder, { onDelete: 'CASCADE', nullable: true })
  @JoinColumn({
    name: 'parent_id',
    foreignKeyConstraintName: 'fk_folders_parent',
  })
  parent?: Folder | null;

  @Column({ type: 'text' })
  name: string;

  /**
   * Set on the system folders satsy files into by itself. They cannot be
   * renamed, moved, or deleted — every incoming file needs a destination that
   * is guaranteed to still be there.
   */
  @Column({ type: 'text', nullable: true })
  systemKind: SystemFolder | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;

  /**
   * The trash. A deleted folder stamps this same instant onto every folder and
   * file below it, which is what lets a restore bring back exactly the subtree
   * that went in — no extra column, and no way for two deletions to be
   * confused for one.
   */
  @DeleteDateColumn({ type: 'timestamptz' })
  deletedAt: Date | null;
}
