import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readServiceConfig, startServer } from '@cinema/shared/server/runtime';
import { createApp } from './app.js';
import { createAuthEmailSender } from './auth-email.js';
import { env } from './config/env.js';
import { db } from './database.js';
import { createTicketDelivery } from './ticket-delivery.js';

const config = await readServiceConfig(env, 'notification');
const integration = env.INTEGRATION_MODULE
  ? await import(pathToFileURL(resolve(env.INTEGRATION_MODULE)))
  : {};
await integration.prepare?.(db);
const smtpConfig = {
  smtpHost: env.SMTP_HOST,
  smtpPort: env.SMTP_PORT,
  smtpFrom: env.RESEND_FROM ?? env.SMTP_FROM,
  resendApiKey: env.RESEND_API_KEY,
  smtpSecure: env.SMTP_SECURE,
  smtpUser: env.SMTP_USER,
  smtpPassword: env.SMTP_PASSWORD,
};
const delivery = createTicketDelivery(db, {
  ...smtpConfig,
  maxAttempts: env.NOTIFICATION_MAX_ATTEMPTS,
});
const authEmail = createAuthEmailSender(smtpConfig);
const app = createApp({
  db,
  key: config.notificationKey,
  publicKey: config.publicKey,
  acceptTicket: integration.acceptTicket ?? delivery.acceptTicket,
  authEmail,
});
startServer(app, {
  db,
  port: env.PORT,
  work: integration.acceptTicket ? undefined : delivery.deliverNext,
});
