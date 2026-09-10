import { Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import { CalendarConnectionsRepository } from './calendar-connections.repository.js';
import { CalendarQueue } from './calendar-queue.service.js';

@Injectable()
export class CalendarRecovery implements OnApplicationBootstrap {
  constructor(
    private readonly connections: CalendarConnectionsRepository,
    private readonly queue: CalendarQueue,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.queue.ensureFallback();
    const connections = await this.connections.activeWatches();
    for (const connection of connections) {
      await this.queue.scheduleRenewal(
        connection.userId,
        connection.watchExpiresAt ?? new Date(),
      );
    }
  }
}
