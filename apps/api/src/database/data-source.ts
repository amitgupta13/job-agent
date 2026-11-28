import type { DataSourceOptions } from 'typeorm';
import { config } from '../config.js';
import { Analysis, Application } from './entities.js';
import { Init1795860000000 } from './migrations/1795860000000-init.js';

export const dataSourceOptions: DataSourceOptions = {
  type: 'postgres',
  host: config.DB_HOST,
  port: config.DB_PORT,
  username: config.DB_USER,
  password: config.DB_PASSWORD,
  database: config.DB_NAME,
  entities: [Analysis, Application],
  migrations: [Init1795860000000],
  synchronize: false,
};
