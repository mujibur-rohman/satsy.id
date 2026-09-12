import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, LessThan, Not, IsNull, Repository } from 'typeorm';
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

  async historyBefore(userId: string, before: Date) {
    const rows = await this.find(userId, {
      where: {
        createdAt: LessThan(before),
        role: In(['user', 'assistant']),
        content: Not(IsNull()),
      },
      order: { createdAt: 'DESC', id: 'DESC' },
      take: 40,
    });
    return rows.reverse().map((row) => ({
      role: row.role as 'user' | 'assistant',
      content: row.content!,
    }));
  }

  /**
   * When the user last said something, on any channel. Backed by
   * `idx_messages_user_inbound`; without that partial index this walks back
   * over every outbound reply before finding the first inbound row.
   */
  async lastInboundAt(userId: string): Promise<Date | null> {
    const [row] = await this.find(userId, {
      where: { direction: 'inbound' },
      order: { createdAt: 'DESC' },
      take: 1,
    });
    return row?.createdAt ?? null;
  }
}
