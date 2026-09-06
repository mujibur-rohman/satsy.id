import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { ConversationQueue } from './conversation-queue.service.js';
import { ConversationsRepository } from './conversations.repository.js';

@Injectable()
export class ConversationRecovery
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(ConversationRecovery.name);
  private timer?: ReturnType<typeof setInterval>;
  private running?: Promise<void>;
  constructor(
    private readonly turns: ConversationsRepository,
    private readonly queue: ConversationQueue,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.recover();
    this.timer = setInterval(() => {
      void this.recover();
    }, 30_000);
    this.timer.unref();
  }

  recover(): Promise<void> {
    if (this.running) return this.running;
    this.running = this.sweep()
      .catch((error: unknown) => {
        this.logger.error('Conversation recovery failed', error);
      })
      .finally(() => {
        this.running = undefined;
      });
    return this.running;
  }

  private async sweep(): Promise<void> {
    let cursor = '0';
    while (true) {
      const pending = await this.turns.pendingPage(cursor);
      if (pending.length === 0) return;
      for (const turn of pending) await this.queue.enqueue(turn);
      cursor = pending[pending.length - 1].sequence;
    }
  }

  async onApplicationShutdown(): Promise<void> {
    clearInterval(this.timer);
    await this.running;
  }
}
