import { Column, Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { User } from './user.entity.js';
@Entity('usage_counters')
export class UsageCounter {
  @PrimaryColumn({ type: 'uuid' }) userId: string;
  @PrimaryColumn({ type: 'date' }) period: string;
  @Column({ type: 'integer', default: 0 }) aiTurns: number;
  @Column({ type: 'integer', default: 0 }) trialAiTurns: number;
  @Column({ type: 'integer', default: 0 }) captures: number;
  @Column({ type: 'integer', default: 0 }) sttSeconds: number;
  @Column({ type: 'integer', default: 0 }) fileReads: number;
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'user_id',
    foreignKeyConstraintName: 'usage_counters_user_id_fkey',
  })
  user?: User;
}
