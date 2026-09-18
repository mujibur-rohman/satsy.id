import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DocumentJob } from '../../database/entities/index.js';
import { ScopedRepository } from '../../database/scoped.repository.js';

@Injectable()
export class DocumentJobsRepository extends ScopedRepository<DocumentJob> {
  constructor(@InjectRepository(DocumentJob) repository: Repository<DocumentJob>) {
    super(repository);
  }

  protected override get resourceLabel(): string { return 'Pekerjaan PDF'; }

  recent(userId: string, limit = 30): Promise<DocumentJob[]> {
    return this.find(userId, { order: { createdAt: 'DESC' }, take: Math.min(Math.max(limit, 1), 100) });
  }
}
