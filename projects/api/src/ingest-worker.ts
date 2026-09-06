import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { IngestWorkerAppModule } from './ingest-worker.module.js';

const app = await NestFactory.createApplicationContext(IngestWorkerAppModule);
app.enableShutdownHooks();
new Logger('IngestWorker').log('Ingest worker started');
