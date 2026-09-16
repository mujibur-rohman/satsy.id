import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { configuration } from './config/configuration.js';
import { validateEnv } from './config/env.validation.js';
import { DatabaseModule } from './database/database.module.js';
import { IngestWorkerModule } from './modules/ingest/ingest-worker.module.js';
import { HeartbeatModule } from './services/heartbeat/heartbeat.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      load: [configuration],
      validate: validateEnv,
      envFilePath: ['.env.local', '.env'],
    }),
    DatabaseModule,
    IngestWorkerModule,
    HeartbeatModule.forProcess('ingest-worker'),
  ],
})
export class IngestWorkerAppModule {}
