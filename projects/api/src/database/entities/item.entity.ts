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
import { Message } from './message.entity.js';
import { User } from './user.entity.js';

export const ITEM_KINDS = ['reminder', 'task', 'event', 'contact'] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];

export const ITEM_STATUSES = [
  'active',
  'in_progress',
  'done',
  'snoozed',
  'cancelled',
  'archived',
] as const;
export type ItemStatus = (typeof ITEM_STATUSES)[number];

export const ITEM_CREATORS = ['ai', 'user', 'system'] as const;
export type ItemCreator = (typeof ITEM_CREATORS)[number];

/**
 * Actionable records live here: reminders, tasks, events and contacts.
 * Free-form notes live in `memories`, where the agent can retrieve them as
 * context as well as the dashboard can edit them.
 */
@Entity('items')
// The three indexes that carry the scheduler. Declared here as well as in the
// migration so `npm run db:check` stays a real drift detector.
@Index('idx_items_due', ['dueAt'], {
  where: "status = 'active' AND deleted_at IS NULL AND due_at IS NOT NULL",
})
@Index('idx_items_user_kind', ['userId', 'kind', 'status'], {
  where: 'deleted_at IS NULL',
})
@Index('idx_items_stale', ['userId', 'updatedAt'], {
  where:
    "kind = 'task' AND status NOT IN ('done', 'snoozed', 'cancelled', 'archived') AND deleted_at IS NULL",
})
// Carries the sweep that collects reminders missed during an outage (F03 §5).
@Index('idx_items_undelivered', ['userId', 'dueAt'], {
  where:
    "kind = 'reminder' AND status = 'active' AND deleted_at IS NULL AND notified_at IS NULL AND due_at IS NOT NULL",
})
export class Item {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id', foreignKeyConstraintName: 'fk_items_user' })
  user?: User;

  @Column({ type: 'enum', enum: ITEM_KINDS, enumName: 'item_kind' })
  kind: ItemKind;

  @Column({
    type: 'enum',
    enum: ITEM_STATUSES,
    enumName: 'item_status',
    default: 'active',
  })
  status: ItemStatus;

  /** Stable ordering inside task-board columns. */
  @Column({ type: 'integer', default: 0 })
  sortOrder: number;

  @Column({ type: 'text' })
  title: string;

  @Column({ type: 'text', nullable: true })
  body: string | null;

  /** Structured contact details; populated only when `kind` is `contact`. */
  @Column({ type: 'text', nullable: true })
  contactEmail: string | null;

  @Column({ type: 'text', nullable: true })
  contactPhone: string | null;

  @Column({ type: 'text', nullable: true })
  contactCompany: string | null;

  /** UTC, always. The user's timezone only applies when displaying and scheduling. */
  @Column({ type: 'timestamptz', nullable: true })
  dueAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  endsAt: Date | null;

  @Column({ type: 'boolean', default: false })
  allDay: boolean;

  /** RRULE (RFC 5545), not a homegrown format. Null when it runs once. */
  @Column({ type: 'text', nullable: true })
  recurrence: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  recurrenceUntil: Date | null;

  /** 1 highest .. 4 lowest, null when unset. */
  @Column({ type: 'smallint', nullable: true })
  priority: number | null;

  @Column({ type: 'text', array: true, default: () => "'{}'" })
  tags: string[];

  /** Reminders that involve another person (F03 §4.5). */
  @Column({ type: 'uuid', nullable: true })
  targetContactId: string | null;

  @ManyToOne(() => Item, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({
    name: 'target_contact_id',
    foreignKeyConstraintName: 'fk_items_target_contact',
  })
  targetContact?: Item | null;

  /** Whatever the user called them, kept verbatim when no contact item exists yet. */
  @Column({ type: 'text', nullable: true })
  targetLabel: string | null;

  /**
   * When the due reminder went out. Null means it is still owed — which is
   * what stops a restarted worker from sending it twice, and what the
   * missed-reminder sweep looks for.
   */
  @Column({ type: 'timestamptz', nullable: true })
  notifiedAt: Date | null;

  /**
   * How many minutes before `due_at` the heads-up goes out. Null is the
   * default and means one message, at the hour.
   *
   * Bounded in the database as well as in the service: a negative lead would
   * schedule the heads-up after the reminder, and SMALLINT would wrap rather
   * than complain.
   */
  @Check(
    'items_lead_minutes_range',
    'lead_minutes IS NULL OR (lead_minutes > 0 AND lead_minutes <= 10080)',
  )
  @Column({ type: 'smallint', nullable: true })
  leadMinutes: number | null;

  @Column({ type: 'timestamptz', nullable: true })
  snoozedUntil: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  completedAt: Date | null;

  /** Provenance: lets satsy answer "where did this come from?". */
  @Column({ type: 'uuid', nullable: true })
  sourceMessageId: string | null;

  @ManyToOne(() => Message, { nullable: true })
  @JoinColumn({
    name: 'source_message_id',
    foreignKeyConstraintName: 'fk_items_source_message',
  })
  sourceMessage?: Message | null;

  @Column({ type: 'text', default: 'ai' })
  createdBy: ItemCreator;

  /** Classification confidence, 0..1. Drives the one-tap correction in F02. */
  @Column({ type: 'real', nullable: true })
  confidence: number | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;

  @DeleteDateColumn({ type: 'timestamptz', nullable: true })
  deletedAt: Date | null;
}
