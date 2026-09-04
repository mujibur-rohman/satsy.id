import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import type { DatabaseConfig } from '../config/configuration.js';
import { buildDataSourceOptions } from './data-source-options.js';

/**
 * Global so that a feature module only ever needs
 * `TypeOrmModule.forFeature([...])` to reach its repositories.
 */
@Global()
@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        buildDataSourceOptions(config.getOrThrow<DatabaseConfig>('database')),
    }),
  ],
  exports: [TypeOrmModule],
})
export class DatabaseModule {}
