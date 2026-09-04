import { DataSource } from 'typeorm';
import { configuration } from '../config/configuration.js';
import { buildDataSourceOptions } from './data-source-options.js';

/**
 * Entry point for the TypeORM CLI only — the running app builds its own
 * DataSource through DatabaseModule. The env is read straight from
 * `process.env`, which the `db:*` scripts fill from `.env` via
 * `node --env-file-if-exists`.
 */
export default new DataSource(buildDataSourceOptions(configuration().database));
