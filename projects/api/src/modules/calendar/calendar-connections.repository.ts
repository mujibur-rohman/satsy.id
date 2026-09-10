import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CalendarConnection } from '../../database/entities/index.js';
import { ScopedRepository } from '../../database/scoped.repository.js';

@Injectable()
export class CalendarConnectionsRepository extends ScopedRepository<CalendarConnection> {
  constructor(
    @InjectRepository(CalendarConnection)
    repository: Repository<CalendarConnection>,
  ) {
    super(repository);
  }

  findByWatchChannel(channelId: string): Promise<CalendarConnection | null> {
    return this.repository.findOne({
      where: { watchChannelId: channelId, status: 'active' },
    });
  }

  async activeUserIds(): Promise<string[]> {
    const rows = await this.repository.find({
      where: { status: 'active' },
      select: { userId: true },
    });
    return rows.map((row) => row.userId);
  }

  activeWatches(): Promise<CalendarConnection[]> {
    return this.repository.find({ where: { status: 'active' } });
  }
}
