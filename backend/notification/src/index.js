import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readServiceConfig, startServer } from '@cinema/shared/server/runtime';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { db } from './database.js';
import { createTicketDelivery } from './ticket-delivery.js';

const config = await readServiceConfig(env, 'notification');
const integration = env.INTEGRATION_MODULE
  ? await import(pathToFileURL(resolve(env.INTEGRATION_MODULE)))
  : {};
await integration.prepare?.(db);
const delivery = createTicketDelivery(db, {
  smtpHost: env.SMTP_HOST,
  smtpPort: env.SMTP_PORT,
  smtpFrom: env.SMTP_FROM,
  smtpSecure: env.SMTP_SECURE,
  smtpUser: env.SMTP_USER,
  smtpPassword: env.SMTP_PASSWORD,
  maxAttempts: env.NOTIFICATION_MAX_ATTEMPTS,
});
const app = createApp({
  db,
  key: config.notificationKey,
  publicKey: config.publicKey,
  acceptTicket: integration.acceptTicket ?? delivery.acceptTicket,
});
startServer(app, {
  db,
  port: env.PORT,
  work: integration.acceptTicket ? undefined : delivery.deliverNext,
});
