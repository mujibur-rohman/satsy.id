import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Message } from '../../database/entities/index.js';
import { MessagesRepository } from './messages.repository.js';

@Module({
  imports: [TypeOrmModule.forFeature([Message])],
  providers: [MessagesRepository],
  exports: [MessagesRepository],
})
export class MessagesModule {}
