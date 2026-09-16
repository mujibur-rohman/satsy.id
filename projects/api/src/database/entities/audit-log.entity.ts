import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export const AUDIT_ACTIONS = [
  'data_export',
  'data_delete',
  'admin_read',
  'consent_change',
  'account_change',
  'preference_change',
  'admin_login',
  'admin_login_failed',
  'admin_action',
  'admin_export',
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

/**
 * 03-model-data.md §audit_log, required by 06-privasi-keamanan-pdp.md.
 *
 * `user_id` carries no foreign key on purpose: the log has to outlive the
 * account it describes, and a cascade would erase the record of the deletion
 * along with it.
 */
@Entity('audit_log')
@Index('idx_audit_log_user_time', ['userId', 'createdAt'])
export class AuditLog {
  @PrimaryGeneratedColumn('increment', { type: 'bigint' })
  id: string;

  @Column({ type: 'uuid', nullable: true })
  userId: string | null;

  /** `user`, `system`, or `admin:<id>`. */
  @Column({ type: 'text' })
  actor: string;

  @Column({ type: 'text' })
  action: AuditAction;

  @Column({ type: 'text', nullable: true })
  target: string | null;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, unknown> | null;

  @Column({ type: 'inet', nullable: true })
  ipAddress: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
