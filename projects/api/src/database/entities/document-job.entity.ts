import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { User } from './user.entity.js';

export const PDF_OPERATIONS = [
  'PDF01', 'PDF02', 'PDF03', 'PDF04', 'PDF05', 'PDF06',
  'PDF07', 'PDF08', 'PDF09', 'PDF10', 'PDF11', 'PDF12',
] as const;
export type PdfOperation = (typeof PDF_OPERATIONS)[number];
export type DocumentJobStatus = 'running' | 'succeeded' | 'partial' | 'failed';

@Entity('document_jobs')
@Index('idx_document_jobs_user_created', ['userId', 'createdAt'])
export class DocumentJob {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id', foreignKeyConstraintName: 'fk_document_jobs_user' })
  user?: User;

  @Column({ type: 'text' })
  operation: PdfOperation;

  @Column({ type: 'text', default: 'running' })
  status: DocumentJobStatus;

  @Column({ type: 'jsonb', default: () => "'[]'::jsonb" })
  inputIds: string[];

  @Column({ type: 'jsonb', default: () => "'{}'::jsonb" })
  parameters: Record<string, unknown>;

  @Column({ type: 'jsonb', default: () => "'[]'::jsonb" })
  outputIds: string[];

  @Column({ type: 'text', nullable: true })
  errorCode: string | null;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @Column({ type: 'bigint', default: 0 })
  inputBytes: string;

  @Column({ type: 'bigint', default: 0 })
  outputBytes: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
