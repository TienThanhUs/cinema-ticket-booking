import { createServiceApp } from '@cinema/shared/server/app';
import { env } from './config/env.js';
import { db } from './database.js';
import { mountTicketDelivery } from './ticket-route.js';
import { createTicketDelivery } from './ticket-delivery.js';

export function createApp(options = {}) {
  const database = options.db ?? db;
  const delivery = options.acceptTicket
    ? options
    : createTicketDelivery(database, {
        smtpHost: env.SMTP_HOST,
        smtpPort: env.SMTP_PORT,
        smtpFrom: env.SMTP_FROM,
        smtpSecure: env.SMTP_SECURE,
        smtpUser: env.SMTP_USER,
        smtpPassword: env.SMTP_PASSWORD,
        maxAttempts: env.NOTIFICATION_MAX_ATTEMPTS,
      });
  return createServiceApp({
    env,
    service: 'notification',
    db: database,
    routes: (app) => mountTicketDelivery(app, { ...options, acceptTicket: delivery.acceptTicket }),
  });
}
