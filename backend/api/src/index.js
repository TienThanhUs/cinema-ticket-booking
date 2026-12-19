import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readServiceConfig, startServer } from '@cinema/shared/server/runtime';
import { serviceClient } from '@cinema/shared/server/service-config';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { db } from './database.js';
import { processCheckout } from './modules/checkout-service.js';
import { createSeatBookingCheckoutAdapter } from './modules/seat-booking/checkout-adapter.js';

const config = await readServiceConfig(env, 'api');
const integration = env.INTEGRATION_MODULE
  ? await import(pathToFileURL(resolve(env.INTEGRATION_MODULE)))
  : {};
await integration.prepare?.(db);
const notify = serviceClient({
  url: env.NOTIFICATION_URL,
  privateKey: config.privateKey,
  key: config.notificationKey,
  audience: 'notification',
});
const app = createApp({ db, webhookSecret: config.webhookSecret, notify, ...integration });
const booking =
  integration.booking ??
  createSeatBookingCheckoutAdapter(db, {
    paymentTtlSeconds: env.BOOKING_PAYMENT_TTL_SECONDS,
  });
const payment = serviceClient({
  url: env.PAYMENT_URL,
  privateKey: config.privateKey,
  key: config.paymentKey,
  audience: 'payment',
});
startServer(app, {
  port: env.PORT,
  db,
  work: () => processCheckout(db, { booking, payment, notify }),
});
