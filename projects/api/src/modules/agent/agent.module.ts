import { AttachmentsModule } from '../attachments/attachments.module.js';
import { SearchFilesTool, DownloadFileTool, RenameFileTool, MoveFileTool, DeleteFileTool, CaptionFileTool } from './tools/file-tools.js';
import { SaveLinkTool } from './tools/save-link.tool.js';
import { Module } from '@nestjs/common';
import { ItemsModule } from '../items/items.module.js';
import { MemoriesModule } from '../memories/memories.module.js';
import { UsersModule } from '../users/users.module.js';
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
import { UpdatePreferencesTool } from './tools/update-preferences.tool.js';
import { FinanceModule } from '../finance/finance.module.js';
import { CreateFinancialTransactionTool, CreateFinancialTransactionsTool, SearchFinancialTransactionsTool, SearchFinancialTransactionsByTimeTool, UpdateFinancialTransactionTool, DeleteFinancialTransactionTool, DeleteFinancialTransactionsTool, GetFinancialReportTool, GetLargestFinancialExpenseTool, ListFinancialBudgetsTool, CreateFinancialBudgetTool, UpdateFinancialBudgetTool, DeleteFinancialBudgetTool } from './tools/finance-tools.js';
import { DocumentsModule } from '../documents/documents.module.js';
import { CreateDocumentJobTool } from './tools/document-tools.js';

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
  UpdatePreferencesTool,
  // Appended, not slotted in among the memory tools. The order is part of the
  // cached prompt prefix (04 §3), and adding to the end is the one change that
  // leaves every earlier tool's position alone.
  SearchFilesTool,
  DownloadFileTool,
  CreateFinancialTransactionTool,
  SearchFinancialTransactionsTool,
  UpdateFinancialTransactionTool,
  DeleteFinancialTransactionTool,
  CreateDocumentJobTool,
  SaveLinkTool,
  RenameFileTool,
  MoveFileTool,
  DeleteFileTool,
  CaptionFileTool,
  CreateFinancialTransactionsTool,
  DeleteFinancialTransactionsTool,
  GetFinancialReportTool,
  ListFinancialBudgetsTool,
  CreateFinancialBudgetTool,
  UpdateFinancialBudgetTool,
  DeleteFinancialBudgetTool,
  SearchFinancialTransactionsByTimeTool,
  GetLargestFinancialExpenseTool,
];

@Module({
  imports: [AttachmentsModule, ItemsModule, MemoriesModule, UsersModule, FinanceModule, DocumentsModule],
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
