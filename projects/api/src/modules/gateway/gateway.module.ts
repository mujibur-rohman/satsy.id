import { WahaApi } from './whatsapp/waha-api.js';
import { WahaAdapter } from './whatsapp/waha.adapter.js';
import { WhatsAppPacer } from './whatsapp/whatsapp-pacer.service.js';
import { QueueModule } from '../queue/queue.module.js';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ChannelsConfig } from '../../config/configuration.js';
import { ConversationsModule } from '../conversations/conversations.module.js';
import { ChannelsModule } from '../channels/channels.module.js';
import { IngestModule } from '../ingest/ingest.module.js';
import { ItemsModule } from '../items/items.module.js';
import { MessagesModule } from '../messages/messages.module.js';
import { UsersModule } from '../users/users.module.js';
import { ChannelRegistry } from './channel-registry.js';
import { GatewayService } from './gateway.service.js';
import { TelegramApi } from './telegram/telegram-api.js';
import { TelegramAdapter } from './telegram/telegram.adapter.js';
import { GroupsModule } from '../groups/groups.module.js';

/**
 * The channel gateway. It is a module of this same codebase but a different
 * process (02-arsitektur-teknis.md §2): it holds a long-lived connection and
 * has to keep running whether or not anyone is calling the REST API, so it is
 * deliberately absent from AppModule. Starting the API must not start polling
 * Telegram.
 *
 * Importing this module gives a process the adapters and therefore the ability
 * to *send*. Receiving is GatewayRunner, which lives in the gateway process
 * alone — the scheduler sends reminders without ever polling.
 */
@Module({
  imports: [
    ChannelsModule,
    QueueModule,
    UsersModule,
    MessagesModule,
    ItemsModule,
    ConversationsModule,
    IngestModule,
    GroupsModule,
  ],
  providers: [
    ChannelRegistry,
    GatewayService,
    {
      provide: TelegramApi,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        new TelegramApi(
          config.getOrThrow<ChannelsConfig>('channels').telegramBotToken ?? '',
          config.getOrThrow<ChannelsConfig>('channels').telegramApiUrl,
        ),
    },
    TelegramAdapter,
    WahaApi,
    WahaAdapter,
    WhatsAppPacer,
  ],
  exports: [GatewayService, ChannelRegistry],
})
export class GatewayModule {}
