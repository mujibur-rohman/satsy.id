import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Attachment } from '../../database/entities/index.js';
import { AttachmentsRepository } from './attachments.repository.js';
import { ObjectStorage } from './object-storage.js';
import { S3ObjectStorage } from './s3-object-storage.js';

@Module({
  imports: [TypeOrmModule.forFeature([Attachment])],
  providers: [
    AttachmentsRepository,
    { provide: ObjectStorage, useClass: S3ObjectStorage },
  ],
  exports: [AttachmentsRepository, ObjectStorage],
})
export class AttachmentsModule {}
