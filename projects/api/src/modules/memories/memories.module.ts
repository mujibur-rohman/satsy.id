import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Memory } from '../../database/entities/index.js';
import { Embedder } from './embedder.js';
import { MemoriesRepository } from './memories.repository.js';
import { MemoriesService } from './memories.service.js';
import { OpenAiEmbedder } from './openai-embedder.js';

@Module({
  imports: [TypeOrmModule.forFeature([Memory])],
  providers: [
    MemoriesService,
    MemoriesRepository,
    { provide: Embedder, useClass: OpenAiEmbedder },
  ],
  exports: [MemoriesService, MemoriesRepository],
})
export class MemoriesModule {}
