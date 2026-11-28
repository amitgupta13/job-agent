import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { localOnly } from './common/local-only.js';
import { config } from './config.js';

const app = await NestFactory.create(AppModule);
app.use(localOnly(config.WEB_ORIGIN));
app.setGlobalPrefix('api');
app.enableShutdownHooks();
// Loopback only: there is no authentication and the data is personal.
await app.listen(config.API_PORT, '127.0.0.1');
