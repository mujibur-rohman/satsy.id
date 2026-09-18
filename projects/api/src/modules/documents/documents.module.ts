import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DocumentJob } from '../../database/entities/index.js';
import { AttachmentsModule } from '../attachments/attachments.module.js';
import { DocumentsController } from './documents.controller.js';
import { DocumentJobsRepository } from './document-jobs.repository.js';
import { DocumentsService } from './documents.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([DocumentJob]), AttachmentsModule],
  controllers: [DocumentsController],
  providers: [DocumentsService, DocumentJobsRepository],
  exports: [DocumentsService],
})
export class DocumentsModule {}
