import { WahaAdapter } from './whatsapp/waha.adapter.js';
import { Injectable } from '@nestjs/common';
import type { Channel } from '../../common/types/channel.type.js';
import type { ChannelAdapter } from './channel-adapter.js';
import { TelegramAdapter } from './telegram/telegram.adapter.js';

/**
 * The adapters this process can reach, keyed by channel.
 *
 * Holding them here rather than inside the gateway is what lets the scheduler
 * process send a reminder without also polling Telegram: sending is a stateless
 * HTTP call in both channels, while receiving is the part that must belong to
 * exactly one process.
 */
@Injectable()
export class ChannelRegistry {
  private readonly adapters = new Map<Channel, ChannelAdapter>();

  constructor(telegram: TelegramAdapter, whatsapp: WahaAdapter) {
    this.register(telegram);
    this.register(whatsapp);
  }

  /** Registering the same channel twice replaces it — which is how tests swap in a fake. */
  register(adapter: ChannelAdapter): void {
    this.adapters.set(adapter.channel, adapter);
  }

  get(channel: Channel): ChannelAdapter | undefined {
    return this.adapters.get(channel);
  }

  all(): ChannelAdapter[] {
    return [...this.adapters.values()];
  }
}
