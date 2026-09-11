import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Attachment, Folder } from '../../database/entities/index.js';
import { AttachmentsController } from './attachments.controller.js';
import { AttachmentsRepository } from './attachments.repository.js';
import { AttachmentsService } from './attachments.service.js';
import { FoldersController } from './folders.controller.js';
import { FoldersRepository } from './folders.repository.js';
import { FoldersService } from './folders.service.js';
import { ObjectStorage } from './object-storage.js';
import { S3ObjectStorage } from './s3-object-storage.js';

/**
 * Folders live here rather than in a module of their own.
 *
 * Every folder operation ends in a file and every file operation starts in a
 * folder — ingestion needs the system folder before it can write a row, and a
 * restore needs both. Two modules would have to import each other.
 */
@Module({
  imports: [TypeOrmModule.forFeature([Attachment, Folder])],
  controllers: [AttachmentsController, FoldersController],
  providers: [
    AttachmentsService,
    AttachmentsRepository,
    FoldersService,
    FoldersRepository,
    { provide: ObjectStorage, useClass: S3ObjectStorage },
  ],
  exports: [
    AttachmentsRepository,
    AttachmentsService,
    FoldersRepository,
    FoldersService,
    ObjectStorage,
  ],
})
export class AttachmentsModule {}
