import { Module } from '@nestjs/common';
import { AttachmentsModule } from '../attachments/attachments.module.js';
import { QueueModule } from '../queue/queue.module.js';
import { IngestQueue } from './ingest-queue.service.js';
import { IngestService } from './ingest.service.js';

/**
 * The producer half of ingestion: asking for media to be read, and asking
 * whether it has been. Importing this gives a process neither the object
 * store nor the transcription client — that is `IngestWorkerModule`, and the
 * separation is what keeps the gateway from doing slow work on the way in.
 */
@Module({
  imports: [AttachmentsModule, QueueModule],
  providers: [IngestQueue, IngestService],
  exports: [IngestQueue, IngestService],
})
export class IngestModule {}
