import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { User } from './user.entity.js';
export const BILLING_PLANS = [
  'small_monthly',
  'small_yearly',
  'pro_monthly',
  'pro_yearly',
  'max_monthly',
  'max_yearly',
] as const;
export type BillingPlan = (typeof BILLING_PLANS)[number];

/** The tier a paid plan grants. Written to `users.plan` when a payment lands. */
export function tierOfBillingPlan(plan: BillingPlan): 'small' | 'pro' | 'max' {
  return plan.startsWith('small_')
    ? 'small'
    : plan.startsWith('max_')
      ? 'max'
      : 'pro';
}
@Entity('subscriptions')
export class Subscription {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'uuid', unique: true }) userId: string;
  @Column({ type: 'text' }) plan: BillingPlan;
  @Column({ type: 'text', default: 'active' }) status:
    'active' | 'past_due' | 'expired';
  @Column({ type: 'integer' }) priceIdr: number;
  @Column({ type: 'timestamptz' }) currentPeriodStart: Date;
  @Column({ type: 'timestamptz' }) currentPeriodEnd: Date;
  @Column({ type: 'text', default: 'tripay' }) gateway: string;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
  @UpdateDateColumn({ type: 'timestamptz' }) updatedAt: Date;
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'user_id',
    foreignKeyConstraintName: 'subscriptions_user_id_fkey',
  })
  user?: User;
}
