import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { Channel } from '../../common/types/channel.type.js';
import { ChannelLink } from '../../database/entities/index.js';
import { ScopedRepository } from '../../database/scoped.repository.js';

@Injectable()
export class ChannelLinksRepository extends ScopedRepository<ChannelLink> {
  constructor(
    @InjectRepository(ChannelLink) repository: Repository<ChannelLink>,
  ) {
    super(repository);
  }

  protected override get resourceLabel(): string {
    return 'Kanal';
  }

  /**
   * The one lookup that cannot be scoped by owner: a message arriving from
   * Telegram or WhatsApp carries a channel identity and nothing else, and
   * finding out whose it is *is* the question. Everything downstream uses the
   * `userId` this returns.
   */
  findByIdentity(
    channel: Channel,
    channelUserId: string,
  ): Promise<ChannelLink | null> {
    return this.repository.findOne({ where: { channel, channelUserId } });
  }

  listActive(userId: string): Promise<ChannelLink[]> {
    return this.find(userId, {
      where: { isActive: true },
      order: { createdAt: 'ASC' },
    });
  }
}
