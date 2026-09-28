import { Module } from '@nestjs/common';
import { QueueModule } from '../queue/queue.module.js';
import { ConfigService } from '@nestjs/config';
import type { ChannelsConfig } from '../../config/configuration.js';
import { ChannelsModule } from '../channels/channels.module.js';
import { EnergyModule } from '../energy/energy.module.js';
import { TelegramApi } from '../gateway/telegram/telegram-api.js';
import { WahaApi } from '../gateway/whatsapp/waha-api.js';
import { WahaAdapter } from '../gateway/whatsapp/waha.adapter.js';
import { WhatsAppPacer } from '../gateway/whatsapp/whatsapp-pacer.service.js';
import { OpenAiResponsesClient } from '../agent/openai-responses.client.js';
import { ResponsesClient } from '../agent/responses-client.js';
import { ConversationsModule } from '../conversations/conversations.module.js';
import { IngestModule } from '../ingest/ingest.module.js';
import { GroupsController } from './groups.controller.js';
import { GroupsService } from './groups.service.js';

@Module({
  imports: [ChannelsModule, EnergyModule, QueueModule, ConversationsModule, IngestModule],
  controllers: [GroupsController],
  providers: [
    GroupsService,
    WahaApi,
    WhatsAppPacer,
    WahaAdapter,
    { provide: ResponsesClient, useClass: OpenAiResponsesClient },
    {
      provide: TelegramApi,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        new TelegramApi(
          config.getOrThrow<ChannelsConfig>('channels').telegramBotToken ?? '',
        ),
    },
  ],
  exports: [GroupsService],
})
export class GroupsModule {}
