import { Module } from '@nestjs/common';
import { AttachmentsModule } from '../attachments/attachments.module.js';
import { GatewayModule } from '../gateway/gateway.module.js';
import { MemoriesModule } from '../memories/memories.module.js';
import { MessagesModule } from '../messages/messages.module.js';
import { UsageModule } from '../usage/usage.module.js';
import { UsersModule } from '../users/users.module.js';
import { VaultModule } from '../vault/vault.module.js';
import { IngestModule } from './ingest.module.js';
import { IngestProcessor } from './ingest.processor.js';
import { IngestWorker } from './ingest.worker.service.js';
import { OpenAiTranscriber } from './openai-transcriber.js';
import { HttpLinkReader } from './http-link-reader.js';
import { LinkReader } from './link-reader.js';
import { OpenAiFileReader } from './openai-file-reader.js';
import { Transcriber } from './transcriber.js';
import { FileReader } from './file-reader.js';

/**
 * The consumer half, and the only place the transcription client exists.
 *
 * GatewayModule comes in for the adapters: downloading a file is the one thing
 * that has to go back to the channel it came from, and only an adapter knows
 * how (02-arsitektur-teknis.md §3.1). It brings the ability to send with it,
 * which is unused here — the ingest process never talks to a user.
 *
 * MemoriesModule is here because what a file said outlives the conversation it
 * arrived in (F02 §4, F06 §6), and saving that is part of reading it.
 *
 * VaultModule is the other half of that: a photo whose text contains a NIK
 * locks itself, and what it said goes in encrypted instead (F07 §4).
 */
@Module({
  imports: [
    IngestModule,
    AttachmentsModule,
    MemoriesModule,
    MessagesModule,
    UsersModule,
    UsageModule,
    GatewayModule,
    VaultModule,
  ],
  providers: [
    IngestWorker,
    IngestProcessor,
    { provide: Transcriber, useClass: OpenAiTranscriber },
    { provide: FileReader, useClass: OpenAiFileReader },
    { provide: LinkReader, useClass: HttpLinkReader },
  ],
  exports: [IngestWorker],
})
export class IngestWorkerModule {}
