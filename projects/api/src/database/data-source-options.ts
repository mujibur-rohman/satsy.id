import type { DataSourceOptions } from 'typeorm';
import type { DatabaseConfig } from '../config/configuration.js';
import { entities } from './entities/index.js';
import { migrations } from './migrations/index.js';
import { SnakeNamingStrategy } from './snake-naming.strategy.js';

/**
 * One place that builds the options, so the running API and the TypeORM CLI
 * cannot drift apart — the CLI writing a migration against a different schema
 * than the app reads is a failure that only shows up in production.
 */
export function buildDataSourceOptions(
  config: DatabaseConfig,
): DataSourceOptions {
  return {
    type: 'postgres',
    url: config.url,
    ssl: config.ssl,
    logging: config.logging ? 'all' : ['error', 'warn'],
    entities,
    migrations,

    // Never true, in any environment. Schema changes come from a reviewed
    // migration file or they do not happen — 03-model-data.md is explicit that
    // there are no manual schema changes in production, and `synchronize` is
    // exactly that with extra steps.
    synchronize: false,

    // Migrations are run as a deliberate step, not as a side effect of a
    // process starting. Two API instances booting at once would otherwise race
    // for the same lock.
    migrationsRun: false,
    migrationsTableName: 'migrations',

    // Makes `@PrimaryGeneratedColumn('uuid')` resolve to `gen_random_uuid()`,
    // matching the DDL in 03-model-data.md. The default would be
    // `uuid_generate_v4()`, which needs the uuid-ossp extension.
    uuidExtension: 'pgcrypto',

    namingStrategy: new SnakeNamingStrategy(),
  };
}
