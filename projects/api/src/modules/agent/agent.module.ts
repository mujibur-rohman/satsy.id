import { Module } from '@nestjs/common';
import { ItemsModule } from '../items/items.module.js';
import { MemoriesModule } from '../memories/memories.module.js';
import { AgentService } from './agent.service.js';
import { OpenAiResponsesClient } from './openai-responses.client.js';
import { ResponsesClient } from './responses-client.js';
import { AGENT_TOOLS } from './tools/agent-tool.js';
import { CreateItemTool } from './tools/create-item.tool.js';
import {
  CompleteItemTool,
  DeleteItemTool,
  GetAgendaTool,
  SearchItemsTool,
  SnoozeItemTool,
  UpdateItemTool,
} from './tools/item-tools.js';
import {
  DeleteMemoryTool,
  SaveMemoryTool,
  SearchMemoryTool,
  UpdateMemoryTool,
} from './tools/memory-tools.js';

const TOOLS = [
  CreateItemTool,
  SearchItemsTool,
  CompleteItemTool,
  SnoozeItemTool,
  UpdateItemTool,
  DeleteItemTool,
  GetAgendaTool,
  SaveMemoryTool,
  SearchMemoryTool,
  UpdateMemoryTool,
  DeleteMemoryTool,
];

@Module({
  imports: [ItemsModule, MemoriesModule],
  providers: [
    AgentService,
    ...TOOLS,
    { provide: ResponsesClient, useClass: OpenAiResponsesClient },
    {
      // A literal array, never Object.keys() or a Set. Tool order is part of
      // the cached prompt prefix, and an order that varies between processes
      // invalidates the cache at random (04 §3).
      provide: AGENT_TOOLS,
      inject: TOOLS,
      useFactory: (...tools: unknown[]) => tools,
    },
  ],
  exports: [AgentService],
})
export class AgentModule {}
