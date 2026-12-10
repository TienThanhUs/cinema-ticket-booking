import { readServiceConfig, startServer } from '@cinema/shared/server/runtime';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { db } from './database.js';
import { deliverPaymentEvent } from './payments.js';

const config = await readServiceConfig(env, 'payment');
const app = createApp({ db, key: config.paymentKey, publicKey: config.publicKey });
startServer(app, {
  port: env.PORT,
  db,
  work: () =>
    deliverPaymentEvent(db, {
      apiUrl: env.API_URL,
      webhookSecret: config.webhookSecret,
    }),
});
