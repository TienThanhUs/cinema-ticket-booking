import { createServiceApp } from '@cinema/shared/server/app';
import { env } from './config/env.js';
import { db } from './database.js';
import { mountTicketDelivery } from './ticket-route.js';

export function createApp(options = {}) {
  return createServiceApp({
    env,
    service: 'notification',
    db: options.db ?? db,
    routes: (app) => mountTicketDelivery(app, options),
  });
}
