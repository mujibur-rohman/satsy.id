import { Module } from '@nestjs/common';
import { ItemsModule } from '../items/items.module.js';
import { AgentService } from './agent.service.js';
import { OpenAiResponsesClient } from './openai-responses.client.js';
import { ResponsesClient } from './responses-client.js';
import { CreateItemTool } from './tools/create-item.tool.js';

@Module({
  imports: [ItemsModule],
  providers: [
    AgentService,
    CreateItemTool,
    { provide: ResponsesClient, useClass: OpenAiResponsesClient },
  ],
  exports: [AgentService],
})
export class AgentModule {}
