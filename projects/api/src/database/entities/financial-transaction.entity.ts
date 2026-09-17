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
  UpdateDateColumn,
} from 'typeorm';
import { User } from './user.entity.js';
import { Attachment } from './attachment.entity.js';

export const FINANCIAL_TYPES = ['income', 'expense'] as const;
export type FinancialType = (typeof FINANCIAL_TYPES)[number];
export const FINANCIAL_STATUSES = ['confirmed', 'needs_review'] as const;
export type FinancialStatus = (typeof FINANCIAL_STATUSES)[number];

@Entity('financial_transactions')
@Index('idx_financial_transactions_user_time', ['userId', 'occurredAt'])
@Index('idx_financial_transactions_user_category_time', [
  'userId',
  'category',
  'occurredAt',
])
export class FinancialTransaction {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column('uuid') userId: string;
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'user_id',
    foreignKeyConstraintName: 'fk_financial_transactions_user',
  })
  user?: User;
  @Column({ type: 'enum', enum: FINANCIAL_TYPES, enumName: 'financial_type' })
  type: FinancialType;
  @Column({ type: 'integer' })
  @Check('financial_amount_positive', 'amount_idr > 0')
  amountIdr: number;
  @Column({ type: 'timestamptz' }) occurredAt: Date;
  @Column({ type: 'text' }) occurredTimezone: string;
  @Column({ type: 'text', nullable: true }) merchant: string | null;
  @Column({ type: 'text', nullable: true }) description: string | null;
  @Column({ type: 'text', default: 'lainnya' }) category: string;
  @Column({ type: 'text', nullable: true }) paymentSource: string | null;
  @Column({
    type: 'enum',
    enum: FINANCIAL_STATUSES,
    enumName: 'financial_status',
    default: 'confirmed',
  })
  status: FinancialStatus;
  @Column({ type: 'real', nullable: true }) confidence: number | null;
  @Column({ type: 'uuid', nullable: true }) sourceMessageId: string | null;
  @Column({ type: 'uuid', nullable: true }) sourceAttachmentId: string | null;
  @ManyToOne(() => Attachment, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({
    name: 'source_attachment_id',
    foreignKeyConstraintName: 'fk_financial_transactions_source_attachment',
  })
  sourceAttachment?: Attachment | null;
  @Column({ type: 'jsonb', default: {} }) provenanceSnapshot: Record<
    string,
    unknown
  >;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
  @UpdateDateColumn({ type: 'timestamptz' }) updatedAt: Date;
  @DeleteDateColumn({ type: 'timestamptz', nullable: true })
  deletedAt: Date | null;
}
