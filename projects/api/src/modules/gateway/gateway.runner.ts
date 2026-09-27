import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ChannelsConfig } from '../../config/configuration.js';
import type { ChannelAdapter } from './channel-adapter.js';
import { ChannelRegistry } from './channel-registry.js';
import { GatewayService } from './gateway.service.js';
import { GroupsService } from '../groups/groups.service.js';

/**
 * Owns the lifecycle of every adapter: registers them with the gateway, starts
 * them when the process boots, and stops them on shutdown so a redeploy does
 * not leave a polling loop behind.
 */
@Injectable()
export class GatewayRunner
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(GatewayRunner.name);
  private readonly started: ChannelAdapter[] = [];
  private readonly config: ChannelsConfig;
  private groupSweepTimer?: ReturnType<typeof setInterval>;

  constructor(
    private readonly gateway: GatewayService,
    private readonly channels: ChannelRegistry,
    private readonly groups: GroupsService,
    config: ConfigService,
  ) {
    this.config = config.getOrThrow<ChannelsConfig>('channels');
  }

  async onApplicationBootstrap(): Promise<void> {
    for (const adapter of this.channels.all()) {
      if (adapter.channel === 'telegram' && !this.config.telegramBotToken)
        continue;
      if (adapter.channel === 'whatsapp' && !this.config.wahaApiKey) continue;
      await this.startAdapter(adapter);
    }
    if (this.config.telegramBotToken || this.config.wahaApiKey) {
      void this.groups
        .sweep()
        .catch((error) => this.logger.error('Group sweep failed', error));
      this.groupSweepTimer = setInterval(() => {
        void this.groups
          .sweep()
          .catch((error) => this.logger.error('Group sweep failed', error));
      }, 30_000);
    }
  }

  async onApplicationShutdown(): Promise<void> {
    if (this.groupSweepTimer) clearInterval(this.groupSweepTimer);
    await Promise.all(this.started.map((adapter) => adapter.stop()));
  }

  private async startAdapter(adapter: ChannelAdapter): Promise<void> {
    try {
      await adapter.start((message) => this.gateway.handle(message));
      this.started.push(adapter);
      this.logger.log(`${adapter.channel} channel is listening`);
    } catch (error) {
      // One dead channel must not take the others with it — the whole point of
      // Telegram being the fallback when WhatsApp is blocked (F12 §8).
      this.logger.error(`${adapter.channel} channel failed to start`, error);
    }
  }
}
