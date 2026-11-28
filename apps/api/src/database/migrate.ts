import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { dataSourceOptions } from './data-source.js';

const dataSource = new DataSource(dataSourceOptions);
await dataSource.initialize();
try {
  const applied = await dataSource.runMigrations();
  console.log(applied.length ? `Applied: ${applied.map((m) => m.name).join(', ')}` : 'No pending migrations');
} finally {
  await dataSource.destroy();
}
