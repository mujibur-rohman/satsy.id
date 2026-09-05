import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ChannelsConfig } from '../../config/configuration.js';
import { ChannelsModule } from '../channels/channels.module.js';
import { MessagesModule } from '../messages/messages.module.js';
import { UsersModule } from '../users/users.module.js';
import { GatewayRunner } from './gateway.runner.js';
import { GatewayService } from './gateway.service.js';
import { TelegramApi } from './telegram/telegram-api.js';
import { TelegramAdapter } from './telegram/telegram.adapter.js';

/**
 * The channel gateway. It is a module of this same codebase but a different
 * process (02-arsitektur-teknis.md §2): it holds a long-lived connection and
 * has to keep running whether or not anyone is calling the REST API, so it is
 * deliberately absent from AppModule. Starting the API must not start polling
 * Telegram.
 */
@Module({
  imports: [ChannelsModule, UsersModule, MessagesModule],
  providers: [
    GatewayService,
    GatewayRunner,
    {
      provide: TelegramApi,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        new TelegramApi(
          config.getOrThrow<ChannelsConfig>('channels').telegramBotToken ?? '',
        ),
    },
    TelegramAdapter,
  ],
  exports: [GatewayService],
})
export class GatewayModule {}
