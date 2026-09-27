import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { configuration } from './config/configuration.js';
import { validateEnv } from './config/env.validation.js';
import { DatabaseModule } from './database/database.module.js';
import { ConversationsWorkerModule } from './modules/conversations/conversations-worker.module.js';
import { HeartbeatModule } from './services/heartbeat/heartbeat.module.js';
import { GroupsWorkerModule } from './modules/groups/groups-worker.module.js';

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
    ConversationsWorkerModule,
    GroupsWorkerModule,
    HeartbeatModule.forProcess('agent-worker'),
  ],
})
export class AgentWorkerAppModule {}
