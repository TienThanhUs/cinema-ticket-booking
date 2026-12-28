import { createServiceApp } from '@cinema/shared/server/app';
import { createAuthEmailSender } from './auth-email.js';
import { mountAuthEmailRoutes } from './auth-email-route.js';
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
        smtpFrom: env.RESEND_FROM ?? env.SMTP_FROM,
        resendApiKey: env.RESEND_API_KEY,
        smtpSecure: env.SMTP_SECURE,
        smtpUser: env.SMTP_USER,
        smtpPassword: env.SMTP_PASSWORD,
        maxAttempts: env.NOTIFICATION_MAX_ATTEMPTS,
      });
  const authEmail =
    options.authEmail ??
    createAuthEmailSender({
      smtpHost: env.SMTP_HOST,
      smtpPort: env.SMTP_PORT,
      smtpFrom: env.RESEND_FROM ?? env.SMTP_FROM,
      resendApiKey: env.RESEND_API_KEY,
      smtpSecure: env.SMTP_SECURE,
      smtpUser: env.SMTP_USER,
      smtpPassword: env.SMTP_PASSWORD,
      transport: options.transport,
    });
  return createServiceApp({
    env,
    service: 'notification',
    db: database,
    routes: (app) => {
      mountTicketDelivery(app, { ...options, acceptTicket: delivery.acceptTicket });
      mountAuthEmailRoutes(app, { ...options, authEmail });
    },
  });
}
