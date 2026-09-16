import { Module, type DynamicModule } from '@nestjs/common';
import { RedisModule } from '../redis/redis.module.js';
import {
  HEARTBEAT_PROCESS,
  HeartbeatService,
  type ProcessName,
} from './heartbeat.service.js';

/**
 * Imported by every entrypoint with its own name: `HeartbeatModule.forProcess('gateway')`.
 *
 * The name is a parameter rather than an env var because it is a property of
 * the entrypoint file, not of the deployment. Reading it from the environment
 * is how two containers end up reporting as the same process.
 */
@Module({})
export class HeartbeatModule {
  static forProcess(name: ProcessName): DynamicModule {
    return {
      module: HeartbeatModule,
      imports: [RedisModule],
      providers: [
        { provide: HEARTBEAT_PROCESS, useValue: name },
        HeartbeatService,
      ],
      exports: [HeartbeatService],
    };
  }
}
