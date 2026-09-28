import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { User } from './user.entity.js';
import { Subscription, type BillingPlan } from './subscription.entity.js';

export interface PaymentInstruction {
  title: string;
  steps: string[];
}
@Entity('payments')
@Unique('payments_user_id_request_key_key', ['userId', 'requestKey'])
@Unique('payments_gateway_reference_key', ['gatewayReference'])
export class Payment {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'uuid' }) userId: string;
  @Column({ type: 'uuid', nullable: true }) subscriptionId: string | null;
  @Column({ type: 'uuid' }) requestKey: string;
  @Column({ type: 'text' }) plan: BillingPlan;
  @Column({ type: 'integer' }) amountIdr: number;
  /** `upgrade` buys Max for the days left on Pro; it starts no new period. */
  @Column({ type: 'text', default: 'purchase' }) kind: 'purchase' | 'upgrade' | 'energy';
  /** Energy credited to the cycle recorded at checkout, once payment clears. */
  @Column({ type: 'integer', nullable: true }) energyUnits: number | null;
  @Column({ type: 'date', nullable: true }) energyPeriod: string | null;
  @Column({ type: 'text', default: 'pending' }) status:
    'pending' | 'paid' | 'failed' | 'expired' | 'refunded';
  /** The gateway's channel code, lowercased: `qris2`, `briva`, `dana`. */
  @Column({ type: 'text', default: 'qris' }) method: string;
  /** The channel as the gateway names it, e.g. "BRI Virtual Account". */
  @Column({ type: 'text', nullable: true }) paymentName: string | null;
  @Column({ type: 'text', unique: true }) gatewayOrderId: string;
  @Column({ type: 'text', nullable: true }) gatewayReference: string | null;
  @Column({ type: 'text', nullable: true }) qrUrl: string | null;
  /** Virtual account or retail payment number. */
  @Column({ type: 'text', nullable: true }) payCode: string | null;
  /** The gateway's hosted page; the only way to pay by e-wallet redirect. */
  @Column({ type: 'text', nullable: true }) checkoutUrl: string | null;
  @Column({ type: 'jsonb', nullable: true }) instructions:
    PaymentInstruction[] | null;
  @Column({ type: 'timestamptz' }) expiresAt: Date;
  @Column({ type: 'timestamptz', nullable: true }) paidAt: Date | null;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'user_id',
    foreignKeyConstraintName: 'payments_user_id_fkey',
  })
  user?: User;
  @ManyToOne(() => Subscription, { nullable: true })
  @JoinColumn({
    name: 'subscription_id',
    foreignKeyConstraintName: 'payments_subscription_id_fkey',
  })
  subscription?: Subscription;
}
