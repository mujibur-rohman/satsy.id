import { Column, Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { User } from './user.entity.js';
@Entity('usage_counters')
export class UsageCounter {
 @PrimaryColumn({type:'uuid'}) userId: string;
 @PrimaryColumn({type:'date'}) period: string;
 @Column({type:'integer',default:0}) aiTurns: number;
 @Column({type:'integer',default:0}) trialAiTurns: number;
 @Column({type:'integer',default:0}) captures: number;
 @ManyToOne(()=>User,{onDelete:'CASCADE'}) @JoinColumn({name:'user_id'}) user?: User;
}
