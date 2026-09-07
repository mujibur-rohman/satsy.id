import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Memory } from '../../database/entities/index.js';
import { Embedder } from './embedder.js';
import { MemoriesController } from './memories.controller.js';
import { MemoriesRepository } from './memories.repository.js';
import { MemoriesService } from './memories.service.js';
import { OpenAiEmbedder } from './openai-embedder.js';

@Module({
  imports: [TypeOrmModule.forFeature([Memory])],
  controllers: [MemoriesController],
  providers: [
    MemoriesService,
    MemoriesRepository,
    { provide: Embedder, useClass: OpenAiEmbedder },
  ],
  exports: [MemoriesService, MemoriesRepository, Embedder],
})
export class MemoriesModule {}
