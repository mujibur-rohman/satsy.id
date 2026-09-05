import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Message } from '../../database/entities/index.js';
import { ScopedRepository } from '../../database/scoped.repository.js';

@Injectable()
export class MessagesRepository extends ScopedRepository<Message> {
  constructor(@InjectRepository(Message) repository: Repository<Message>) {
    super(repository);
  }

  protected override get resourceLabel(): string {
    return 'Pesan';
  }

  /**
   * True when this exact channel message has already been stored. WAHA retries
   * failed webhooks and Telegram can redeliver an update after a restart, so
   * the same message arriving twice is expected rather than exceptional
   * (F12 §7).
   */
  async alreadySeen(
    userId: string,
    channelMessageId: string,
  ): Promise<boolean> {
    return this.exists(userId, { channelMessageId, direction: 'inbound' });
  }
}
