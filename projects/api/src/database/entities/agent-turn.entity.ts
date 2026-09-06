import {
  Column,
  CreateDateColumn,
  Entity,
  Generated,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import type { Channel } from '../../common/types/channel.type.js';
import type { AgentReply } from '../../modules/agent/agent.service.js';
import { User } from './user.entity.js';
import { Message } from './message.entity.js';

@Entity('agent_turns')
@Index(
  'uq_agent_turn_identity',
  ['userId', 'channel', 'channelUserId', 'channelMessageId'],
  { unique: true },
)
@Index('uq_agent_turn_sequence', ['sequence'], { unique: true })
@Index('idx_agent_turn_pending', ['userId', 'sequence'], {
  where: 'completed_at IS NULL',
})
export class AgentTurn {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column('uuid') userId: string;
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'user_id',
    foreignKeyConstraintName: 'fk_agent_turn_user',
  })
  user?: User;

  @Column({ type: 'bigint' }) @Generated('increment') sequence: string;
  @Column({ type: 'text' }) channel: Channel;
  @Column({ type: 'text' }) channelUserId: string;
  @Column({ type: 'text' }) channelMessageId: string;
  @Column('uuid') inboundMessageId: string;
  @ManyToOne(() => Message, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'inbound_message_id',
    foreignKeyConstraintName: 'fk_agent_turn_message',
  })
  inboundMessage?: Message;

  @Column({ type: 'jsonb', nullable: true }) reply: AgentReply | null;
  @Column({ type: 'integer', default: 0 }) failures: number;
  @Column({ type: 'timestamptz', nullable: true }) completedAt: Date | null;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
}
