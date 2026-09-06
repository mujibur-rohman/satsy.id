import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn, Unique } from 'typeorm';
import { User } from './user.entity.js';
import { Subscription, type BillingPlan } from './subscription.entity.js';
@Entity('payments') @Unique(['userId','requestKey'])
export class Payment {
 @PrimaryGeneratedColumn('uuid') id: string;
 @Column({type:'uuid'}) userId: string;
 @Column({type:'uuid',nullable:true}) subscriptionId: string|null;
 @Column({type:'uuid'}) requestKey: string;
 @Column({type:'text'}) plan: BillingPlan;
 @Column({type:'integer'}) amountIdr: number;
 @Column({type:'text',default:'pending'}) status: 'pending'|'paid'|'failed'|'expired'|'refunded';
 @Column({type:'text',default:'qris'}) method: string;
 @Column({type:'text',unique:true}) gatewayOrderId: string;
 @Column({type:'text',nullable:true}) qrUrl: string|null;
 @Column({type:'timestamptz'}) expiresAt: Date;
 @Column({type:'timestamptz',nullable:true}) paidAt: Date|null;
 @CreateDateColumn({type:'timestamptz'}) createdAt: Date;
 @ManyToOne(()=>User,{onDelete:'CASCADE'}) @JoinColumn({name:'user_id'}) user?: User;
 @ManyToOne(()=>Subscription,{nullable:true}) @JoinColumn({name:'subscription_id'}) subscription?: Subscription;
}
