import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AgentTurn } from '../../database/entities/index.js';
import { MessagesModule } from '../messages/messages.module.js';
import { QueueModule } from '../queue/queue.module.js';
import { ConversationsRepository } from './conversations.repository.js';
import { ConversationQueue } from './conversation-queue.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([AgentTurn]), MessagesModule, QueueModule],
  providers: [ConversationsRepository, ConversationQueue],
  exports: [ConversationsRepository, ConversationQueue],
})
export class ConversationsModule {}
