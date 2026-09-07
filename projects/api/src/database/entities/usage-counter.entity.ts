import { Column, Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { User } from './user.entity.js';

/**
 * Periods come in two shapes because the plans do: reminders and tasks are
 * capped per day, events and AI turns per month (F11 §2). One table with a
 * period marker beats two near-identical ones, and means the next quota with
 * a different rhythm does not need a new table.
 */
export const USAGE_PERIOD_KINDS = ['day', 'month'] as const;
export type UsagePeriodKind = (typeof USAGE_PERIOD_KINDS)[number];

@Entity('usage_counters')
export class UsageCounter {
  @PrimaryColumn({ type: 'uuid' }) userId: string;

  @PrimaryColumn({ type: 'text', default: 'month' })
  periodKind: UsagePeriodKind;

  /**
   * Start of the period **in the user's timezone**: the date itself for a
   * day, the 1st for a month. Someone in WIB whose quota refills at 07:00
   * would call that broken, and they would be right.
   */
  @PrimaryColumn({ type: 'date' }) period: string;

  @Column({ type: 'integer', default: 0 }) aiTurns: number;
  @Column({ type: 'integer', default: 0 }) trialAiTurns: number;
  @Column({ type: 'integer', default: 0 }) captures: number;
  @Column({ type: 'integer', default: 0 }) sttSeconds: number;
  @Column({ type: 'integer', default: 0 }) fileReads: number;
  @Column({ type: 'integer', default: 0 }) remindersCreated: number;
  @Column({ type: 'integer', default: 0 }) tasksCreated: number;
  @Column({ type: 'integer', default: 0 }) eventsCreated: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'user_id',
    foreignKeyConstraintName: 'usage_counters_user_id_fkey',
  })
  user?: User;
}
