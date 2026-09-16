import { EnergyModule } from '../energy/energy.module.js';
import { AttachmentsModule } from '../attachments/attachments.module.js';
import { Module } from '@nestjs/common';
import { AgentModule } from '../agent/agent.module.js';
import { ChannelsModule } from '../channels/channels.module.js';
import { GatewayModule } from '../gateway/gateway.module.js';
import { IngestModule } from '../ingest/ingest.module.js';
import { ItemsModule } from '../items/items.module.js';
import { MessagesModule } from '../messages/messages.module.js';
import { UsersModule } from '../users/users.module.js';
import { ConversationsModule } from './conversations.module.js';
import { ConversationWorker } from './conversation-worker.service.js';
import { ConversationProcessor } from './conversation.processor.js';
import { ConversationRecovery } from './conversation.recovery.js';

@Module({
  imports: [
    AttachmentsModule,
    EnergyModule,
    ConversationsModule,
    AgentModule,
    GatewayModule,
    IngestModule,
    ChannelsModule,
    ItemsModule,
    MessagesModule,
    UsersModule,
  ],
  providers: [ConversationWorker, ConversationProcessor, ConversationRecovery],
  exports: [ConversationWorker],
})
export class ConversationsWorkerModule {}
