import { WahaProcessor } from './modules/gateway/whatsapp/waha.processor.js';
import { QueueModule } from './modules/queue/queue.module.js';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { configuration } from './config/configuration.js';
import { validateEnv } from './config/env.validation.js';
import { DatabaseModule } from './database/database.module.js';
import { GatewayModule } from './modules/gateway/gateway.module.js';
import { GatewayRunner } from './modules/gateway/gateway.runner.js';
import { HeartbeatModule } from './services/heartbeat/heartbeat.module.js';
import { GroupsModule } from './modules/groups/groups.module.js';

/** Root module of the gateway process. The API's AppModule is its sibling, not its parent. */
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
    GatewayModule,
    GroupsModule,
    QueueModule,
    HeartbeatModule.forProcess('gateway'),
  ],
  providers: [GatewayRunner, WahaProcessor],
})
export class GatewayAppModule {}
