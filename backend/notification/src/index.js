import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readServiceConfig, startServer } from '@cinema/shared/server/runtime';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { db } from './database.js';

const config = await readServiceConfig(env, 'notification');
const integration = env.INTEGRATION_MODULE
  ? await import(pathToFileURL(resolve(env.INTEGRATION_MODULE)))
  : {};
await integration.prepare?.(db);
const app = createApp({
  db,
  key: config.notificationKey,
  publicKey: config.publicKey,
  ...integration,
});
startServer(app, { db, port: env.PORT });
