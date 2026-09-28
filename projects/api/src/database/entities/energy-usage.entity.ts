import { Column, Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { User } from './user.entity.js';

/**
 * Energy spent per calendar month (F11 §2). One row per user per month, and
 * the balance is never stored: it is the plan's allowance minus `spent`, so an
 * upgrade mid-month raises what is left at once and a lapse lowers it, with
 * nothing to recompute.
 */
@Entity('energy_usage')
export class EnergyUsage {
  @PrimaryColumn({ type: 'uuid' }) userId: string;

  /**
   * The 1st of the month **in the user's timezone**. Someone in WIB whose
   * energy refilled at 07:00 would call that broken, and they would be right.
   */
  @PrimaryColumn({ type: 'date' }) period: string;

  @Column({ type: 'integer', default: 0 }) spent: number;
  @Column({ type: 'integer', default: 0 }) purchased: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'user_id',
    foreignKeyConstraintName: 'energy_usage_user_id_fkey',
  })
  user?: User;
}
