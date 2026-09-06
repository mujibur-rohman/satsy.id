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
}
